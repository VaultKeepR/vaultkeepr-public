import AuthenticationServices
import LocalAuthentication
import UIKit
import CryptoKit
import CommonCrypto
import Security

@objc public class AutofillCrypto: NSObject {
    @objc public static func encryptGCM(_ plain: Data, key: Data) -> [String: Data]? {
        guard let symKey = try? SymmetricKey(data: key) else { return nil }
        do {
            let sealed = try AES.GCM.seal(plain, using: symKey)
            let nonce = sealed.nonce.withUnsafeBytes { Data($0) }
            let combined = sealed.ciphertext + sealed.tag
            return ["iv": nonce, "data": combined]
        } catch {
            return nil
        }
    }

    @objc public static func decryptGCM(_ combined: Data, key: Data, iv: Data) -> Data? {
        guard let symKey = try? SymmetricKey(data: key) else { return nil }
        let nonce = try? AES.GCM.Nonce(data: iv)
        guard let nonce = nonce else { return nil }
        let tagLen = 16
        guard combined.count > tagLen else { return nil }
        let cipher = combined.prefix(combined.count - tagLen)
        let tag = combined.suffix(tagLen)
        do {
            let sealed = try AES.GCM.SealedBox(nonce: nonce, ciphertext: cipher, tag: tag)
            return try AES.GCM.open(sealed, using: symKey)
        } catch {
            return nil
        }
    }
}

private let kAppGroup = "group.com.vaultkeeper.app"
private let kCredentialsKey = "vault_autofill_credentials"
private let kRequireBiometricKey = "vault_autofill_require_biometric"
private let kEnvelopeVersion = 3

struct CredentialItem {
    let url: String
    let username: String
    let password: String
    let totpSecret: String?
}

private extension String {
    func leftPad(toLength: Int) -> String {
        if count >= toLength { return self }
        return String(repeating: "0", count: toLength - count) + self
    }
}

private func base32Decode(_ input: String) -> Data? {
    let alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    let clean = input.uppercased().replacingOccurrences(of: "=", with: "")
        .replacingOccurrences(of: " ", with: "")
    var bits = ""
    for char in clean {
        guard let idx = alphabet.firstIndex(of: char) else { return nil }
        let val = alphabet.distance(from: alphabet.startIndex, to: idx)
        bits += String(val, radix: 2).leftPad(toLength: 5)
    }
    var bytes = [UInt8]()
    for i in stride(from: 0, to: bits.count - 7, by: 8) {
        let start = bits.index(bits.startIndex, offsetBy: i)
        let end = bits.index(start, offsetBy: 8)
        if let byte = UInt8(String(bits[start..<end]), radix: 2) {
            bytes.append(byte)
        }
    }
    return Data(bytes)
}


private let kSEKeyTag = "com.vaultkeepr.autofill.envelope.se"

// Clé privée du Secure Enclave créée par l'app (voir CredentialIdentityStoreModule.m).
// Son usage exige la biométrie : le LAContext doit être authentifié avant l'appel.
private func loadSEPrivateKey(context: LAContext) -> SecKey? {
    let query: [String: Any] = [
        kSecClass as String: kSecClassKey,
        kSecAttrApplicationTag as String: Data(kSEKeyTag.utf8),
        kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
        kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
        kSecAttrAccessGroup as String: kAppGroup,
        kSecReturnRef as String: true,
        kSecMatchLimit as String: kSecMatchLimitOne,
        kSecUseAuthenticationContext as String: context,
    ]
    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    guard status == errSecSuccess, let ref = result else { return nil }
    return (ref as! SecKey)
}

private func decryptEnvelope(_ cipher: Data, context: LAContext) -> Data? {
    guard let privateKey = loadSEPrivateKey(context: context) else { return nil }
    var error: Unmanaged<CFError>?
    let plain = SecKeyCreateDecryptedData(
        privateKey,
        .eciesEncryptionCofactorVariableIVX963SHA256AESGCM,
        cipher as CFData,
        &error)
    return plain as Data?
}

private func requireBiometricForAutofill() -> Bool {
    guard let sharedDefaults = UserDefaults(suiteName: kAppGroup) else { return true }

    if let stored = sharedDefaults.object(forKey: kRequireBiometricKey) as? NSNumber {
        return stored.boolValue
    }
    return true
}



private func readCredentialsFromAppGroup(context: LAContext? = nil) -> [CredentialItem] {
    guard let sharedDefaults = UserDefaults(suiteName: kAppGroup) else { return [] }
    guard let blobString = sharedDefaults.string(forKey: kCredentialsKey),
          let data = blobString.data(using: .utf8),
          let blob = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
          let version = blob["v"] as? Int, version == kEnvelopeVersion,
          let dataB64 = blob["data"] as? String,
          let cipher = Data(base64Encoded: dataB64),
          let context = context,
          let plain = decryptEnvelope(cipher, context: context) else {
        return []
    }
    guard let json = try? JSONSerialization.jsonObject(with: plain) as? [[String: Any]] else { return [] }
    return json.compactMap { dict in
        let url = dict["url"] as? String ?? ""
        let username = dict["username"] as? String ?? ""
        let password = dict["password"] as? String ?? ""
        let totpSecret = dict["totpSecret"] as? String
        guard !username.isEmpty, !password.isEmpty else { return nil }
        return CredentialItem(url: url, username: username, password: password, totpSecret: totpSecret)
    }
}



// MARK: - Passkeys (WebAuthn)

// Entrée passkey du vault, même blob chiffré que les mots de passe (items type "passkey").
struct PasskeyItem {
    let id: String
    let rpId: String
    let userName: String
    let userIdData: Data      // userHandle = userId décodé base64url
    let credentialIdData: Data // credentialId décodé base64url
    let privateKeyHex: String // PKCS8 hex ES256 (PAS en Secure Enclave : import temporaire)
}

private func base64URLDecode(_ s: String) -> Data? {
    var std = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while std.count % 4 != 0 { std += "=" }
    return Data(base64Encoded: std)
}

private func dataFromHex(_ s: String) -> Data? {
    let chars = Array(s)
    guard chars.count % 2 == 0, !chars.isEmpty else { return nil }
    var bytes = [UInt8]()
    bytes.reserveCapacity(chars.count / 2)
    for i in stride(from: 0, to: chars.count, by: 2) {
        guard let b = UInt8(String(chars[i...i + 1]), radix: 16) else { return nil }
        bytes.append(b)
    }
    return Data(bytes)
}

private func sha256(_ data: Data) -> Data {
    Data(SHA256.hash(data: data))
}

private func readPasskeysFromAppGroup(context: LAContext) -> [PasskeyItem] {
    guard let sharedDefaults = UserDefaults(suiteName: kAppGroup),
          let blobString = sharedDefaults.string(forKey: kCredentialsKey),
          let data = blobString.data(using: .utf8),
          let blob = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
          let version = blob["v"] as? Int, version == kEnvelopeVersion,
          let dataB64 = blob["data"] as? String,
          let cipher = Data(base64Encoded: dataB64),
          let plain = decryptEnvelope(cipher, context: context),
          let json = try? JSONSerialization.jsonObject(with: plain) as? [[String: Any]] else {
        return []
    }
    return json.compactMap { dict in
        guard let type = dict["type"] as? String, type == "passkey",
              let id = dict["recordIdentifier"] as? String,
              let rpId = dict["rpId"] as? String, !rpId.isEmpty,
              let credentialIdB64 = dict["credentialId"] as? String,
              let credentialIdData = base64URLDecode(credentialIdB64),
              let userHandleB64 = dict["userHandle"] as? String,
              let userIdData = base64URLDecode(userHandleB64),
              let privateKeyHex = dict["privateKeyHex"] as? String, !privateKeyHex.isEmpty else { return nil }
        return PasskeyItem(
            id: id,
            rpId: rpId,
            userName: dict["user"] as? String ?? "",
            userIdData: userIdData,
            credentialIdData: credentialIdData,
            privateKeyHex: privateKeyHex)
    }
}

// Signature P256 (CryptoKit) en ASN.1 DER (format WebAuthn ES256).
// privateKeyHex = scalaire brut 32 octets (p256.utils.randomSecretKey), PAS du PKCS8.
private func es256Sign(scalar: Data, message: Data) -> Data? {
    guard scalar.count == 32,
          let key = try? P256.Signing.PrivateKey(rawRepresentation: scalar) else { return nil }
    guard let sig = try? key.signature(for: message) else { return nil }
    let r = Data(sig.rawRepresentation[0..<32])
    let s = Data(sig.rawRepresentation[32..<64])
    func derInt(_ d: Data) -> Data {
        var v = Data(d)
        while let f = v.first, f == 0 { v.removeFirst() }
        if let f = v.first, f >= 0x80 { v.insert(0x00, at: 0) }
        return Data([0x02]) + Data([UInt8(v.count)]) + v
    }
    let body = derInt(r) + derInt(s)
    return Data([0x30, UInt8(body.count)]) + body
}

// authData : rpIdHash(32) || flags(1, UP|UV) || signCount(4 BE). Pas d'attested data.
private func buildAuthData(rpId: String, counter: UInt32) -> Data {
    var authData = sha256(Data(rpId.utf8))
    authData.append(0x1D) // UP|UV|BE|BS (comme KeePassium : provider tiers synchronisé)
    var bigEndianCounter = counter.bigEndian
    authData.append(Data(bytes: &bigEndianCounter, count: 4))
    return authData
}

private func makeShieldLogoImage(size: CGFloat = 56) -> UIImage? {
    let scale: CGFloat = 2
    let w = size * scale, h = size * scale
    let renderer = UIGraphicsImageRenderer(size: CGSize(width: w, height: h))
    return renderer.image { ctx in
        let c = ctx.cgContext
        let rect = CGRect(origin: .zero, size: CGSize(width: w, height: h))
        let inset: CGFloat = 2
        let box = rect.insetBy(dx: inset, dy: inset)
        let boxW = box.width, boxH = box.height


        let path = UIBezierPath(roundedRect: box, cornerRadius: boxW * 14/64)
        c.saveGState()
        path.addClip()
        let colors = [UIColor(red: 0.9, green: 0.35, blue: 0.35, alpha: 1).cgColor,
                      UIColor(red: 0.75, green: 0.28, blue: 0.28, alpha: 1).cgColor]
        let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: [0, 1])!
        c.drawLinearGradient(grad, start: CGPoint(x: box.minX, y: box.minY), end: CGPoint(x: box.maxX, y: box.maxY), options: [])
        c.restoreGState()


        let s = min(boxW, boxH) / 64
        let tx = box.minX + (boxW - 64 * s) / 2
        let ty = box.minY + (boxH - 64 * s) / 2
        c.translateBy(x: tx, y: ty)
        c.scaleBy(x: s, y: s)


        let shield = UIBezierPath()
        shield.move(to: CGPoint(x: 32, y: 12))
        shield.addLine(to: CGPoint(x: 16, y: 20))
        shield.addLine(to: CGPoint(x: 16, y: 32))
        shield.addCurve(to: CGPoint(x: 32, y: 52), controlPoint1: CGPoint(x: 16, y: 42), controlPoint2: CGPoint(x: 23, y: 52))
        shield.addCurve(to: CGPoint(x: 48, y: 32), controlPoint1: CGPoint(x: 41, y: 52), controlPoint2: CGPoint(x: 48, y: 42))
        shield.addLine(to: CGPoint(x: 48, y: 20))
        shield.close()
        UIColor.white.setStroke()
        shield.lineWidth = 2.5
        shield.lineJoinStyle = .round
        shield.stroke()


        let circle = UIBezierPath(arcCenter: CGPoint(x: 32, y: 30), radius: 5, startAngle: 0, endAngle: .pi * 2, clockwise: true)
        circle.lineWidth = 2.5
        circle.stroke()
        let line = UIBezierPath()
        line.move(to: CGPoint(x: 32, y: 35))
        line.addLine(to: CGPoint(x: 32, y: 43))
        line.lineWidth = 2.5
        line.lineCapStyle = .round
        line.stroke()
    }
}

private func generateTOTP(secret: String, period: Int = 30, digits: Int = 6) -> String? {
    guard let keyData = base32Decode(secret) else { return nil }
    let counter = UInt64(Date().timeIntervalSince1970) / UInt64(period)
    var bigEndianCounter = counter.bigEndian
    let counterData = Data(bytes: &bigEndianCounter, count: 8)

    var hmac = [UInt8](repeating: 0, count: Int(CC_SHA1_DIGEST_LENGTH))
    counterData.withUnsafeBytes { counterPtr in
        keyData.withUnsafeBytes { keyPtr in
            CCHmac(CCHmacAlgorithm(kCCHmacAlgSHA1),
                   keyPtr.baseAddress, keyData.count,
                   counterPtr.baseAddress, counterData.count,
                   &hmac)
        }
    }

    let offset = Int(hmac[19] & 0x0f)
    let code = (UInt32(hmac[offset]) & 0x7f) << 24
        | UInt32(hmac[offset + 1]) << 16
        | UInt32(hmac[offset + 2]) << 8
        | UInt32(hmac[offset + 3])
    let otp = code % UInt32(pow(10, Float(digits)))
    return String(format: "%0\(digits)d", otp)
}

class CredentialProviderViewController: ASCredentialProviderViewController, UITableViewDataSource, UITableViewDelegate {

    private var pendingServiceIdentifiers: [ASCredentialServiceIdentifier]?
    private var pendingOTCRequest: Any? = nil
    private var pendingPasskeyRequest: Any? = nil
    private var pendingPasskeyParameters: Any? = nil // cast ASPasskeyCredentialRequestParameters à l'usage (iOS 17)
    private var loadInProgress = false // évite la double complétion (2e triggerIfReady)
    private var viewHasAppeared = false
    private var candidates: [CredentialItem] = []
    private var visibleCandidates: [CredentialItem] = []
    private var emptyLabel: UILabel?
    private var tableView: UITableView?
    private var isConfigurationMode = false
    private var specificIdentityRequested = false
    private var requestedUser: String? = nil



    override func prepareInterfaceForExtensionConfiguration() {
        isConfigurationMode = true
        loadViewIfNeeded()
        showConfigurationUI()
    }

    private func showConfigurationUI() {

        view.backgroundColor = UIColor(red: 0.047, green: 0.031, blue: 0.031, alpha: 1)


        let glowView = UIView()
        glowView.translatesAutoresizingMaskIntoConstraints = false
        glowView.backgroundColor = UIColor(red: 0.898, green: 0.341, blue: 0.341, alpha: 0.12)
        glowView.layer.cornerRadius = 100
        glowView.layer.shadowColor = UIColor(red: 0.898, green: 0.341, blue: 0.341, alpha: 1).cgColor
        glowView.layer.shadowOffset = .zero
        glowView.layer.shadowRadius = 60
        glowView.layer.shadowOpacity = 0.35
        view.addSubview(glowView)

        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 0
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false


        let icon = UIImageView(image: makeShieldLogoImage(size: 72))
        icon.contentMode = .scaleAspectFit
        icon.layer.shadowColor = UIColor(red: 0.898, green: 0.341, blue: 0.341, alpha: 1).cgColor
        icon.layer.shadowOffset = .zero
        icon.layer.shadowRadius = 20
        icon.layer.shadowOpacity = 0.6
        stack.addArrangedSubview(icon)
        stack.setCustomSpacing(22, after: icon)


        let titleLabel = UILabel()
        titleLabel.text = "VaultKeepR"
        titleLabel.font = .systemFont(ofSize: 26, weight: .bold)
        titleLabel.textColor = .white
        stack.addArrangedSubview(titleLabel)
        stack.setCustomSpacing(10, after: titleLabel)


        let subtitleLabel = UILabel()
        subtitleLabel.text = NSLocalizedString("Decentralized. Private. Yours.", comment: "")
        subtitleLabel.font = .systemFont(ofSize: 14, weight: .regular)
        subtitleLabel.textColor = UIColor(red: 0.710, green: 0.659, blue: 0.659, alpha: 1)
        subtitleLabel.numberOfLines = 0
        subtitleLabel.textAlignment = .center
        stack.addArrangedSubview(subtitleLabel)
        stack.setCustomSpacing(36, after: subtitleLabel)


        let doneButton = UIButton(type: .system)
        doneButton.setTitle(NSLocalizedString("credential_done", comment: ""), for: .normal)
        doneButton.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        doneButton.backgroundColor = UIColor(red: 0.898, green: 0.341, blue: 0.341, alpha: 1)
        doneButton.setTitleColor(.white, for: .normal)
        doneButton.layer.cornerRadius = 14
        doneButton.contentEdgeInsets = UIEdgeInsets(top: 16, left: 52, bottom: 16, right: 52)
        doneButton.layer.shadowColor = UIColor(red: 0.898, green: 0.341, blue: 0.341, alpha: 1).cgColor
        doneButton.layer.shadowOffset = CGSize(width: 0, height: 4)
        doneButton.layer.shadowRadius = 12
        doneButton.layer.shadowOpacity = 0.45
        doneButton.addTarget(self, action: #selector(configurationDoneTapped), for: .touchUpInside)
        stack.addArrangedSubview(doneButton)

        view.addSubview(stack)
        NSLayoutConstraint.activate([
            glowView.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            glowView.centerYAnchor.constraint(equalTo: view.centerYAnchor, constant: -60),
            glowView.widthAnchor.constraint(equalToConstant: 200),
            glowView.heightAnchor.constraint(equalToConstant: 200),

            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 32),
            stack.trailingAnchor.constraint(lessThanOrEqualTo: view.trailingAnchor, constant: -32),
        ])
    }

    @objc private func configurationDoneTapped() {
        authenticateWithBiometrics { [weak self] context in
            guard let self = self else { return }
            guard let context = context else {
                self.extensionContext.completeExtensionConfigurationRequest()
                return
            }
            let creds = readCredentialsFromAppGroup(context: context)
            if !creds.isEmpty {
                self.registerCredentialIdentities(creds) { [weak self] in
                    self?.extensionContext.completeExtensionConfigurationRequest()
                }
            } else {
                self.extensionContext.completeExtensionConfigurationRequest()
            }
        }
    }



    override func provideCredentialWithoutUserInteraction(for credentialIdentity: ASPasswordCredentialIdentity) {


        if requireBiometricForAutofill() {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
            return
        }
        let allCredentials = readCredentialsFromAppGroup()
        if let match = findCredential(in: allCredentials, for: credentialIdentity) {
            extensionContext.completeRequest(withSelectedCredential:
                ASPasswordCredential(user: match.username, password: match.password))
        } else {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
        }
    }

    @available(iOS 17.0, *)
    override func provideCredentialWithoutUserInteraction(for credentialRequest: ASCredentialRequest) {

        // Passkey : le blob est chiffré ECIES vers la clé SE (biométrie obligatoire)
        // → toujours interaction requise, le système rappelle prepareInterface...
        if #available(iOS 17.0, *), credentialRequest is ASPasskeyCredentialRequest {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
            return
        }
        if requireBiometricForAutofill() {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
            return
        }
        if #available(iOS 18.0, *),
           let otcRequest = credentialRequest as? ASOneTimeCodeCredentialRequest {
            let allCredentials = readCredentialsFromAppGroup()
            let sid = otcRequest.credentialIdentity.serviceIdentifier
            let filtered = filterCredentials(allCredentials, for: [sid])
            if let match = filtered.first(where: { $0.totpSecret != nil }),
               let secret = match.totpSecret,
               let code = generateTOTP(secret: secret) {
                let otcCredential = ASOneTimeCodeCredential(code: code)
                extensionContext.completeOneTimeCodeRequest(using: otcCredential)
                return
            }
        }

        guard let pwRequest = credentialRequest as? ASPasswordCredentialRequest,
              let identity = pwRequest.credentialIdentity as? ASPasswordCredentialIdentity else {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
            return
        }
        let allCredentials = readCredentialsFromAppGroup()
        if let match = findCredential(in: allCredentials, for: identity) {
            extensionContext.completeRequest(withSelectedCredential:
                ASPasswordCredential(user: match.username, password: match.password))
        } else {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userInteractionRequired.rawValue, userInfo: nil))
        }
    }



    @available(iOS 17.0, *)
    override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier],
                                        requestParameters: ASPasskeyCredentialRequestParameters) {
        pendingPasskeyParameters = requestParameters
        specificIdentityRequested = false
        requestedUser = nil
        pendingServiceIdentifiers = serviceIdentifiers
        triggerIfReady()
    }

    override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
        specificIdentityRequested = false
        requestedUser = nil
        pendingServiceIdentifiers = serviceIdentifiers
        triggerIfReady()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        viewHasAppeared = true
        triggerIfReady()
    }

    @available(iOS 17.0, *)
    override func prepareInterfaceToProvideCredential(for credentialRequest: ASCredentialRequest) {
        specificIdentityRequested = true
        requestedUser = (credentialRequest as? ASPasswordCredentialRequest)?.credentialIdentity.user
        if #available(iOS 18.0, *), let otcRequest = credentialRequest as? ASOneTimeCodeCredentialRequest {
            pendingOTCRequest = otcRequest
            pendingServiceIdentifiers = [otcRequest.credentialIdentity.serviceIdentifier]
            triggerIfReady()
            return
        }
        if let pkRequest = credentialRequest as? ASPasskeyCredentialRequest {
            pendingPasskeyRequest = pkRequest
            pendingServiceIdentifiers = [pkRequest.credentialIdentity.serviceIdentifier]
            triggerIfReady()
            return
        }
        let serviceIds: [ASCredentialServiceIdentifier] = (credentialRequest as? ASPasswordCredentialRequest)
            .map { [$0.credentialIdentity.serviceIdentifier] } ?? []
        pendingServiceIdentifiers = serviceIds
        triggerIfReady()
    }

    override func prepareInterfaceToProvideCredential(for credentialIdentity: ASPasswordCredentialIdentity) {
        specificIdentityRequested = true
        requestedUser = credentialIdentity.user
        pendingServiceIdentifiers = [credentialIdentity.serviceIdentifier]
        triggerIfReady()
    }

    private func triggerIfReady() {
        guard viewHasAppeared, let ids = pendingServiceIdentifiers else { return }
        pendingServiceIdentifiers = nil
        showCredentialList(serviceIdentifiers: ids)
    }



    private func showCredentialList(serviceIdentifiers: [ASCredentialServiceIdentifier]) {
        authenticateWithBiometrics { [weak self] context in
            guard let self = self, let context = context else {
                self?.extensionContext.cancelRequest(withError: NSError(
                    domain: ASExtensionErrorDomain,
                    code: ASExtensionError.failed.rawValue, userInfo: nil))
                return
            }
            self.loadAndPresentCredentials(serviceIdentifiers: serviceIdentifiers, context: context)
        }
    }

    // Biométrie uniquement : la clé du Secure Enclave n'est pas déverrouillable par code d'accès.
    // Le contexte retourné reste authentifié et sert au déchiffrement (un seul prompt).
    private func authenticateWithBiometrics(completion: @escaping (LAContext?) -> Void) {
        let context = LAContext()
        var error: NSError?
        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
            context.evaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                localizedReason: NSLocalizedString(
                    "credential_auth_reason", comment: "")
            ) { success, _ in
                DispatchQueue.main.async { completion(success ? context : nil) }
            }
        } else {
            DispatchQueue.main.async { completion(nil) }
        }
    }

    private func loadAndPresentCredentials(serviceIdentifiers: [ASCredentialServiceIdentifier], context: LAContext) {
        if loadInProgress { return }
        loadInProgress = true
        if #available(iOS 17.0, *), let pkRequest = pendingPasskeyRequest as? ASPasskeyCredentialRequest {
            pendingPasskeyRequest = nil
            providePasskeyAssertion(pkRequest, context: context)
            return
        }
        if #available(iOS 17.0, *), let params = pendingPasskeyParameters as? ASPasskeyCredentialRequestParameters {
            pendingPasskeyParameters = nil
            providePasskeyFromParameters(params, context: context)
            return
        }

        let allCredentials = readCredentialsFromAppGroup(context: context)

        if allCredentials.isEmpty {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.credentialIdentityNotFound.rawValue, userInfo: nil))
            return
        }

        let filtered = filterCredentials(allCredentials, for: serviceIdentifiers)
        candidates = filtered.isEmpty ? allCredentials : filtered
        candidates.sort { a, b in
            let da = domainFromURL(a.url)
            let db = domainFromURL(b.url)
            if da != db { return da < db }
            return a.username.lowercased() < b.username.lowercased()
        }

        if specificIdentityRequested {
            let direct: CredentialItem?
            if let user = requestedUser {
                direct = candidates.first { $0.username.lowercased() == user.lowercased() } ?? (candidates.count == 1 ? candidates[0] : nil)
            } else {
                direct = candidates.count == 1 ? candidates[0] : nil
            }
            if let cred = direct {
                submit(credential: cred)
                return
            }
        }

        if candidates.count == 1 {
            submit(credential: candidates[0])
            return
        }

        showSelectionUI()
    }

    // MARK: - Passkey assertion (iOS 17+)

    // Flux prepareCredentialList(for:requestParameters:) (suggestion tappe "Continue").
    @available(iOS 17.0, *)
    private func providePasskeyFromParameters(_ params: ASPasskeyCredentialRequestParameters, context: LAContext) {
        let rpDomain = params.relyingPartyIdentifier.lowercased()
        let registered = registeredDomain(rpDomain)
        let allPasskeys = readPasskeysFromAppGroup(context: context)
        var matches = allPasskeys.filter { pk in
            let pkDomain = registeredDomain(pk.rpId.lowercased())
            return pkDomain == rpDomain || pkDomain == registered
        }
        if !params.allowedCredentials.isEmpty {
            let allowed = Set(params.allowedCredentials)
            let filtered = matches.filter { allowed.contains($0.credentialIdData) }
            if !filtered.isEmpty { matches = filtered }
        }
        if matches.isEmpty {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.credentialIdentityNotFound.rawValue, userInfo: nil))
            return
        }
        if matches.count == 1 {
            completeAssertion(for: matches[0], clientDataHash: params.clientDataHash)
            return
        }
        let alert = UIAlertController(title: "VaultKeepR", message: nil, preferredStyle: .actionSheet)
        for item in matches {
            alert.addAction(UIAlertAction(title: item.userName, style: .default) { [weak self] _ in
                self?.completeAssertion(for: item, clientDataHash: params.clientDataHash)
            })
        }
        alert.addAction(UIAlertAction(title: NSLocalizedString("common.cancel", comment: ""), style: .cancel) { [weak self] _ in
            self?.extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.userCanceled.rawValue, userInfo: nil))
        })
        // iPad : ancre sur la vue
        alert.popoverPresentationController?.sourceView = view
        present(alert, animated: true)
    }

    @available(iOS 17.0, *)
    private func completeAssertion(for item: PasskeyItem, clientDataHash: Data) {
        let counter: UInt32 = 0 // cloud-style : 0/0, les RPs sautent la vérification
        let authData = buildAuthData(rpId: item.rpId, counter: counter)
        let message = authData + clientDataHash
        guard let scalar = dataFromHex(item.privateKeyHex),
              let signature = es256Sign(scalar: scalar, message: message) else {
            extensionContext.cancelRequest(withError: NSError(
                domain: ASExtensionErrorDomain,
                code: ASExtensionError.failed.rawValue, userInfo: nil))
            return
        }
        let assertion = ASPasskeyAssertionCredential(
            userHandle: item.userIdData,
            relyingParty: item.rpId,
            signature: signature,
            clientDataHash: clientDataHash,
            authenticatorData: authData,
            credentialID: item.credentialIdData)
        extensionContext.completeAssertionRequest(using: assertion, completionHandler: nil)
    }

    @available(iOS 17.0, *)
    private func providePasskeyAssertion(_ request: ASPasskeyCredentialRequest, context: LAContext) {
        let cancelError = NSError(
            domain: ASExtensionErrorDomain,
            code: ASExtensionError.credentialIdentityNotFound.rawValue, userInfo: nil)
        guard let identity = request.credentialIdentity as? ASPasskeyCredentialIdentity else {
            extensionContext.cancelRequest(withError: cancelError)
            return
        }
        let allPasskeys = readPasskeysFromAppGroup(context: context)
        let rpDomain = identity.serviceIdentifier.identifier.lowercased()
        let registered = registeredDomain(rpDomain)
        var matches = allPasskeys.filter { pk in
            let pkDomain = registeredDomain(pk.rpId.lowercased())
            return pkDomain == rpDomain || pkDomain == registered
        }
        // Identité explicite du système : correspondance exacte sur le credential ID.
        if let exact = matches.first(where: { $0.credentialIdData == identity.credentialID }) {
            matches = [exact]
        }
        guard let item = matches.first else {
            extensionContext.cancelRequest(withError: cancelError)
            return
        }

        let counter: UInt32 = 0 // cloud-style : 0/0, les RPs sautent la vérification
        let authData = buildAuthData(rpId: item.rpId, counter: counter)
        // ES256 sur authenticatorData || SHA256(clientDataJSON) ; le système fournit
        // déjà clientDataHash = SHA256(clientDataJSON).
        let message = authData + request.clientDataHash
        guard let scalar = dataFromHex(item.privateKeyHex),
              let signature = es256Sign(scalar: scalar, message: message) else {
            extensionContext.cancelRequest(withError: cancelError)
            return
        }
        let assertion = ASPasskeyAssertionCredential(
            userHandle: item.userIdData,
            relyingParty: item.rpId,
            signature: signature,
            clientDataHash: request.clientDataHash,
            authenticatorData: authData,
            credentialID: item.credentialIdData)
        extensionContext.completeAssertionRequest(using: assertion, completionHandler: nil)
    }



    private func showSelectionUI() {
        view.backgroundColor = UIColor.black.withAlphaComponent(0.95)
        visibleCandidates = candidates

        let header = UILabel()
        header.text = "VaultKeepR"
        header.textColor = .white
        header.font = .boldSystemFont(ofSize: 20)
        header.textAlignment = .center
        header.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(header)

        let subtitle = UILabel()
        subtitle.text = NSLocalizedString("credential_choose_title", comment: "")
        subtitle.textColor = .lightGray
        subtitle.font = .systemFont(ofSize: 14)
        subtitle.textAlignment = .center
        subtitle.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(subtitle)

        let search = UISearchBar()
        search.searchBarStyle = .minimal
        search.overrideUserInterfaceStyle = .dark
        search.placeholder = NSLocalizedString("credential_search_placeholder", comment: "")
        search.autocapitalizationType = .none
        search.autocorrectionType = .no
        search.delegate = self
        search.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(search)

        let tv = UITableView(frame: .zero, style: .insetGrouped)
        tv.backgroundColor = .clear
        tv.dataSource = self
        tv.delegate = self
        tv.keyboardDismissMode = .onDrag
        tv.register(UITableViewCell.self, forCellReuseIdentifier: "cell")
        tv.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(tv)
        tableView = tv

        let empty = UILabel()
        empty.text = NSLocalizedString("credential_no_result", comment: "")
        empty.textColor = .lightGray
        empty.font = .systemFont(ofSize: 15)
        empty.isHidden = true
        empty.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(empty)
        emptyLabel = empty

        let cancelBtn = UIButton(type: .system)
        cancelBtn.setTitle(NSLocalizedString("cancel", comment: ""), for: .normal)
        cancelBtn.setTitleColor(.systemRed, for: .normal)
        cancelBtn.titleLabel?.font = UIFont.preferredFont(forTextStyle: .body) 
        cancelBtn.titleLabel?.adjustsFontForContentSizeCategory = true
        cancelBtn.accessibilityTraits = .button 
        cancelBtn.accessibilityLabel = NSLocalizedString("cancel", comment: "")
        cancelBtn.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
        cancelBtn.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(cancelBtn)

        NSLayoutConstraint.activate([
            header.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 20),
            header.centerXAnchor.constraint(equalTo: view.centerXAnchor),

            subtitle.topAnchor.constraint(equalTo: header.bottomAnchor, constant: 4),
            subtitle.centerXAnchor.constraint(equalTo: view.centerXAnchor),

            search.topAnchor.constraint(equalTo: subtitle.bottomAnchor, constant: 12),
            search.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 12),
            search.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -12),

            tv.topAnchor.constraint(equalTo: search.bottomAnchor, constant: 4),
            tv.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            tv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            tv.bottomAnchor.constraint(equalTo: cancelBtn.topAnchor, constant: -8),

            empty.topAnchor.constraint(equalTo: tv.topAnchor, constant: 40),
            empty.centerXAnchor.constraint(equalTo: view.centerXAnchor),

            cancelBtn.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            cancelBtn.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -16),
            cancelBtn.heightAnchor.constraint(equalToConstant: 44),
        ])
    }

    @objc private func cancelTapped() {
        extensionContext.cancelRequest(withError: NSError(
            domain: ASExtensionErrorDomain,
            code: ASExtensionError.userCanceled.rawValue, userInfo: nil))
    }



    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return visibleCandidates.count
    }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "cell", for: indexPath)
        let cred = visibleCandidates[indexPath.row]
        var config = cell.defaultContentConfiguration()
        config.text = cred.username
        config.textProperties.color = .white
        config.textProperties.font = UIFont.preferredFont(forTextStyle: .headline) 
        config.textProperties.adjustsFontForContentSizeCategory = true
        let domain = domainFromURL(cred.url)
        var secondary = domain.isEmpty ? cred.url : domain
        if cred.totpSecret != nil { secondary += " · TOTP" }
        config.secondaryText = secondary
        config.secondaryTextProperties.color = .lightGray
        config.secondaryTextProperties.font = UIFont.preferredFont(forTextStyle: .subheadline) 
        config.secondaryTextProperties.adjustsFontForContentSizeCategory = true
        cell.contentConfiguration = config
        cell.backgroundColor = UIColor.white.withAlphaComponent(0.08)
        cell.isAccessibilityElement = true 
        cell.accessibilityTraits = .button
        cell.accessibilityLabel = (config.text ?? "") + ", " + (config.secondaryText ?? "")

        let iconName = cred.totpSecret != nil ? "clock.badge.checkmark.fill" : "key.fill"
        let icon = UIImageView(image: UIImage(systemName: iconName))
        icon.tintColor = .systemOrange
        cell.accessoryView = icon
        return cell
    }

    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        submit(credential: visibleCandidates[indexPath.row])
    }



    private func registerCredentialIdentities(_ credentials: [CredentialItem], completion: (() -> Void)? = nil) {
        let store = ASCredentialIdentityStore.shared
        let identities = credentials.compactMap { cred -> ASPasswordCredentialIdentity? in
            let domain = domainFromURL(cred.url)
            guard !domain.isEmpty else { return nil }
            let serviceId = ASCredentialServiceIdentifier(identifier: domain, type: .domain)
            return ASPasswordCredentialIdentity(
                serviceIdentifier: serviceId,
                user: cred.username,
                recordIdentifier: "vk-\(cred.url)|\(cred.username)")
        }
        guard !identities.isEmpty else { completion?(); return }
        store.replaceCredentialIdentities(with: identities) { _, _ in completion?() }
    }





    private func registeredDomain(_ host: String) -> String {
        let clean = host.lowercased().trimmingCharacters(in: .whitespaces)
        guard !clean.isEmpty else { return clean }
        let labels = clean.split(separator: ".", omittingEmptySubsequences: true).map(String.init)
        guard labels.count >= 2 else { return clean }

        let multiSuffix = Set(["co.uk", "com.au", "org.au", "net.au", "co.jp",
                               "com.br", "com.mx", "co.in", "com.cn", "org.cn"])
        let plus1: Int
        if labels.count >= 3,
           multiSuffix.contains(labels.suffix(2).joined(separator: ".")) {
            plus1 = 3
        } else {
            plus1 = 2
        }
        return labels.suffix(plus1).joined(separator: ".")
    }

    private func findCredential(in credentials: [CredentialItem], for identity: ASPasswordCredentialIdentity) -> CredentialItem? {
        let host = identity.serviceIdentifier.identifier.lowercased()
        let registered = registeredDomain(host)
        let user = identity.user.lowercased()
        return credentials.first { cred in
            let credDomain = registeredDomain(domainFromURL(cred.url))
            return (credDomain == host || credDomain == registered) && cred.username.lowercased() == user
        } ?? credentials.first { cred in
            let credDomain = registeredDomain(domainFromURL(cred.url))
            return credDomain == host || credDomain == registered
        }
    }

    private func domainFromURL(_ url: String) -> String {
        let s = url.trimmingCharacters(in: .whitespaces)
        guard !s.isEmpty else { return "" }
        if let u = URL(string: s.hasPrefix("http") ? s : "https://" + s),
           let host = u.host, !host.isEmpty {
            return host.lowercased()
        }
        return s.lowercased()
    }

    private func filterCredentials(
        _ credentials: [CredentialItem],
        for serviceIdentifiers: [ASCredentialServiceIdentifier]
    ) -> [CredentialItem] {
        guard !serviceIdentifiers.isEmpty else { return credentials }
        var domains = Set<String>()
        for sid in serviceIdentifiers {
            let id = sid.identifier.lowercased()
            let host: String
            if sid.type == .domain {
                host = id
            } else if let url = URL(string: id), let h = url.host {
                host = h.lowercased()
            } else {
                host = id
            }
            domains.insert(registeredDomain(host))
        }
        guard !domains.isEmpty else { return credentials }
        return credentials.filter { cred in
            let credDomain = registeredDomain(domainFromURL(cred.url))
            guard !credDomain.isEmpty else { return false }
            return domains.contains(credDomain)
        }
    }

    private func submit(credential: CredentialItem) {
        if #available(iOS 18.0, *), pendingOTCRequest is ASOneTimeCodeCredentialRequest {
            if let secret = credential.totpSecret, !secret.isEmpty,
               let code = generateTOTP(secret: secret) {
                let otcCredential = ASOneTimeCodeCredential(code: code)
                extensionContext.completeOneTimeCodeRequest(using: otcCredential)
            } else {
                extensionContext.cancelRequest(withError: NSError(
                    domain: ASExtensionErrorDomain,
                    code: ASExtensionError.credentialIdentityNotFound.rawValue, userInfo: nil))
            }
            pendingOTCRequest = nil
            return
        }

        if let secret = credential.totpSecret, !secret.isEmpty,
           let code = generateTOTP(secret: secret) {


            UIPasteboard.general.setItems([["public.utf8-plain-text": code]],
                                          options: [.expirationDate: Date(timeIntervalSinceNow: 20)])
        }
        extensionContext.completeRequest(withSelectedCredential:
            ASPasswordCredential(user: credential.username, password: credential.password))
    }
}

// MARK: - Search

extension CredentialProviderViewController: UISearchBarDelegate {

    func searchBar(_ searchBar: UISearchBar, textDidChange searchText: String) {
        applyFilter(searchText)
    }

    func searchBarSearchButtonClicked(_ searchBar: UISearchBar) {
        searchBar.resignFirstResponder()
    }

    private func applyFilter(_ text: String) {
        let query = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if query.isEmpty {
            visibleCandidates = candidates
        } else {
            visibleCandidates = candidates.filter { cred in
                cred.username.localizedStandardContains(query) || cred.url.localizedStandardContains(query)
            }
        }
        tableView?.reloadData()
        emptyLabel?.isHidden = !visibleCandidates.isEmpty
    }
}
