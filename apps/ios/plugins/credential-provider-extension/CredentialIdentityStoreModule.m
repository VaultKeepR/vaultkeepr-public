#import <React/RCTBridgeModule.h>
#import <React/RCTLog.h>
#import <AuthenticationServices/AuthenticationServices.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <Security/Security.h>

static NSString *const kAppGroup = @"group.com.vaultkeeper.app";
static NSString *const kCredentialsKey = @"vault_autofill_credentials";
static NSString *const kRequireBiometricKey = @"vault_autofill_require_biometric";
// v3 : blob chiffré en ECIES vers la clé publique d'une clé P-256 du Secure Enclave.
// La clé privée exige la biométrie à chaque usage (voir C24).
static NSInteger const kEncryptionVersion = 3;
static NSString *const kSEKeyTag = @"com.vaultkeepr.autofill.envelope.se";
static NSString *const kLegacyKeyAccount = @"vk_autofill_envelope_key";
// C24 : état de la politique biométrique enregistré à la création de la clé SE.
// biometryCurrentSet lie la clé privée à l'ensemble biométrique présent à sa
// création : un ajout ou un retrait de visage la rend définitivement illisible.
// Sans ce suivi, l'export continuerait de réussir (il chiffre vers la clé
// PUBLIQUE, lisible sans biométrie) et l'autofill mourrait en silence.
static NSString *const kPolicyStateKey = @"vault_autofill_policy_state";
static NSString *const kModuleErrorDomain = @"VaultKeeperAutofill";
static NSInteger const kNoBiometryErrorCode = 1;

@interface CredentialIdentityStoreModule : NSObject <RCTBridgeModule>
@end

@implementation CredentialIdentityStoreModule

RCT_EXPORT_MODULE();

+ (NSData *)_base64URLDecode:(NSString *)s {
    if (!s.length) return nil;
    NSMutableString *std = [s mutableCopy];
    [std replaceOccurrencesOfString:@"-" withString:@"+" options:0 range:NSMakeRange(0, std.length)];
    [std replaceOccurrencesOfString:@"_" withString:@"/" options:0 range:NSMakeRange(0, std.length)];
    while (std.length % 4 != 0) [std appendString:@"="];
    return [[NSData alloc] initWithBase64EncodedString:std options:0];
}

+ (NSString *)_accessGroup {
    return @"group.com.vaultkeeper.app";
}

// C24 : état courant de la politique biométrique, ou nil si aucune biométrie n'est
// enrôlée. canEvaluatePolicy (politique biométrique) remplit evaluatedPolicyDomainState,
// qui change à chaque ajout ou retrait de visage / d'empreinte.
+ (NSData *)_currentPolicyDomainState {
    LAContext *context = [[LAContext alloc] init];
    NSError *error = nil;
    if (![context canEvaluatePolicy:LAPolicyDeviceOwnerAuthenticationWithBiometrics error:&error]) {
        return nil;
    }
    return context.evaluatedPolicyDomainState;
}

// C24 : état de politique enregistré dans les shared defaults à la création de la clé.
+ (NSData *)_storedPolicyState {
    NSUserDefaults *sharedDefaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];
    return [sharedDefaults dataForKey:kPolicyStateKey];
}

+ (void)_storePolicyState:(NSData *)state {
    NSUserDefaults *sharedDefaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];
    [sharedDefaults setObject:state forKey:kPolicyStateKey];
    [sharedDefaults synchronize];
}

// C24 : supprime la clé privée SE (ensemble biométrique changé depuis sa création).
+ (void)_deleteSEPrivateKey {
    NSData *tag = [kSEKeyTag dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassKey,
        (__bridge id)kSecAttrApplicationTag: tag,
        (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
        (__bridge id)kSecAttrAccessGroup: [self _accessGroup],
    };
    SecItemDelete((__bridge CFDictionaryRef)query);
}

// Charge la clé privée du Secure Enclave, ou la crée (biométrie courante requise à l'usage).
// C24 : biometryCurrentSet lie la clé privée à l'ensemble biométrique présent à sa
// création. À chaque export, on compare l'état courant à celui enregistré à la création :
// - identique → clé encore vivante ;
// - différent (ou clé antérieure au suivi, état inconnu) → clé morte à vie,
//   indétectable côté extension → suppression + recréation liée à l'ensemble
//   courant + nouvel état enregistré ; le blob v3 est réécrit vers la nouvelle
//   clé publique par l'appelant juste après (guérison au premier export).
// Sans biométrie enrôlée : erreur dédiée, l'appelant saute l'export.
+ (SecKeyRef)_loadOrCreateSEPrivateKey:(NSError **)errorPtr {
    NSData *currentPolicyState = [self _currentPolicyDomainState];
    if (!currentPolicyState) {
        if (errorPtr) *errorPtr = [NSError errorWithDomain:kModuleErrorDomain
                                                     code:kNoBiometryErrorCode
                                                 userInfo:@{NSLocalizedDescriptionKey: @"No biometry enrolled"}];
        return NULL;
    }
    NSData *tag = [kSEKeyTag dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassKey,
        (__bridge id)kSecAttrApplicationTag: tag,
        (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
        (__bridge id)kSecAttrAccessGroup: [self _accessGroup],
        (__bridge id)kSecReturnRef: @YES,
        (__bridge id)kSecMatchLimit: (__bridge id)kSecMatchLimitOne,
    };
    CFTypeRef item = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &item);
    if (status == errSecSuccess) {
        NSData *storedState = [self _storedPolicyState];
        if ([storedState isEqualToData:currentPolicyState]) {
            // Même ensemble biométrique qu'à la création : clé encore vivante.
            return (SecKeyRef)item;
        }
        // Ensemble biométrique changé depuis la création (ou clé antérieure au
        // suivi) : l'export « réussirait » vers la clé publique mais l'extension
        // ne pourrait jamais déchiffrer. Recréer la clé.
        CFRelease(item);
        [self _deleteSEPrivateKey];
    } else if (status != errSecItemNotFound) {
        if (errorPtr) *errorPtr = [NSError errorWithDomain:NSOSStatusErrorDomain code:status userInfo:nil];
        return NULL;
    }

    CFErrorRef cfErr = NULL;
    SecAccessControlRef access = SecAccessControlCreateWithFlags(
        kCFAllocatorDefault,
        kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        kSecAccessControlPrivateKeyUsage | kSecAccessControlBiometryCurrentSet,
        &cfErr);
    if (!access) {
        if (errorPtr) *errorPtr = (__bridge_transfer NSError *)cfErr;
        return NULL;
    }
    NSDictionary *privateAttrs = @{
        (__bridge id)kSecAttrIsPermanent: @YES,
        (__bridge id)kSecAttrApplicationTag: tag,
        (__bridge id)kSecAttrAccessGroup: [self _accessGroup],
        (__bridge id)kSecAttrAccessControl: (__bridge id)access,
    };
    NSDictionary *attrs = @{
        (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
        (__bridge id)kSecAttrKeySizeInBits: @256,
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
        (__bridge id)kSecPrivateKeyAttrs: privateAttrs,
    };
    SecKeyRef key = SecKeyCreateRandomKey((__bridge CFDictionaryRef)attrs, &cfErr);
    CFRelease(access);
    if (!key) {
        if (errorPtr) *errorPtr = (__bridge_transfer NSError *)cfErr;
        return NULL;
    }
    // C24 : lie la clé à l'ensemble biométrique courant (comparé à chaque export).
    [self _storePolicyState:currentPolicyState];
    return key;
}

// Chiffre vers la clé publique : aucune biométrie requise côté app.
+ (NSData *)_encryptForEnvelope:(NSData *)plain error:(NSError **)errorPtr {
    NSError *err = nil;
    SecKeyRef priv = [self _loadOrCreateSEPrivateKey:&err];
    if (!priv) {
        if (errorPtr) *errorPtr = err;
        return nil;
    }
    SecKeyRef pub = SecKeyCopyPublicKey(priv);
    CFRelease(priv);
    if (!pub) {
        if (errorPtr) *errorPtr = [NSError errorWithDomain:NSOSStatusErrorDomain code:errSecInternalError userInfo:nil];
        return nil;
    }
    CFErrorRef cfErr = NULL;
    CFDataRef cipher = SecKeyCreateEncryptedData(
        pub,
        kSecKeyAlgorithmECIESEncryptionCofactorVariableIVX963SHA256AESGCM,
        (__bridge CFDataRef)plain,
        &cfErr);
    CFRelease(pub);
    if (!cipher) {
        if (errorPtr) *errorPtr = (__bridge_transfer NSError *)cfErr;
        return nil;
    }
    return (__bridge_transfer NSData *)cipher;
}

// Supprime l'ancienne clé symétrique (v2), après une écriture v3 réussie.
+ (void)_deleteLegacySymmetricKey {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrAccessGroup: [self _accessGroup],
        (__bridge id)kSecAttrAccount: kLegacyKeyAccount,
    };
    SecItemDelete((__bridge CFDictionaryRef)query);
}

RCT_EXPORT_METHOD(setBiometricRequirement:(BOOL)required)
{
  NSUserDefaults *sharedDefaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];
  [sharedDefaults setBool:required forKey:kRequireBiometricKey];
  [sharedDefaults synchronize];
}

RCT_EXPORT_METHOD(getBiometricRequirement:(RCTResponseSenderBlock)callback)
{
  NSUserDefaults *sharedDefaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];
  BOOL required;
  if ([sharedDefaults objectForKey:kRequireBiometricKey] != nil) {
    required = [sharedDefaults boolForKey:kRequireBiometricKey];
  } else {
    required = YES;
  }
  callback(@[ @(required) ]);
}

RCT_EXPORT_METHOD(saveCredentialIdentities:(NSArray *)credentials
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  NSUserDefaults *sharedDefaults = [[NSUserDefaults alloc] initWithSuiteName:kAppGroup];

  if (credentials.count == 0) {
    [sharedDefaults removeObjectForKey:kCredentialsKey];
    [sharedDefaults synchronize];
    ASCredentialIdentityStore *store = [ASCredentialIdentityStore sharedStore];
    [store removeAllCredentialIdentitiesWithCompletion:^(BOOL s, NSError *e) {
      resolve(@YES);
    }];
    return;
  }

  NSData *jsonData = [NSJSONSerialization dataWithJSONObject:credentials options:0 error:nil];
  if (!jsonData) {
    reject(@"JSON_ERROR", @"Failed to serialize", nil);
    return;
  }

  NSError *encErr = nil;
  NSData *cipherData = [CredentialIdentityStoreModule _encryptForEnvelope:jsonData error:&encErr];
  if (!cipherData) {
    reject(@"ENC_ERROR", @"Failed to encrypt credentials", encErr);
    return;
  }

  NSDictionary *blob = @{
    @"v": @(kEncryptionVersion),
    @"data": [cipherData base64EncodedStringWithOptions:0],
  };
  NSData *blobData = [NSJSONSerialization dataWithJSONObject:blob options:0 error:nil];
  if (!blobData) {
    reject(@"JSON_ERROR", @"Failed to serialize blob", nil);
    return;
  }
  NSString *blobString = [[NSString alloc] initWithData:blobData encoding:NSUTF8StringEncoding];
  [sharedDefaults setObject:blobString forKey:kCredentialsKey];
  [sharedDefaults synchronize];
  [CredentialIdentityStoreModule _deleteLegacySymmetricKey];

  NSMutableArray<id<ASCredentialIdentity>> *identities = [NSMutableArray new];
  for (NSDictionary *cred in credentials) {
    NSString *identifier = cred[@"serviceIdentifier"];
    NSString *user = cred[@"user"];
    NSString *recordId = cred[@"recordIdentifier"];
    NSString *totpSecret = cred[@"totpSecret"];
    if (!identifier.length || !user.length) continue;

    // Entrée passkey (type "passkey" posé par autofillStorage.ts) : identité
    // ASPasskeyCredentialIdentity pour les suggestions clavier iOS 17+.
    if ([cred[@"type"] isKindOfClass:[NSString class]] &&
        [cred[@"type"] isEqualToString:@"passkey"]) {
      if (@available(iOS 17.0, *)) {
        NSString *credentialIdB64 = cred[@"credentialId"];
        NSString *userHandleB64 = cred[@"userHandle"];
        NSData *credentialId = [CredentialIdentityStoreModule _base64URLDecode:credentialIdB64];
        NSData *userHandle = [CredentialIdentityStoreModule _base64URLDecode:userHandleB64];
        if (!credentialId.length || !userHandle.length) continue;
        ASPasskeyCredentialIdentity *pkIdentity = [[ASPasskeyCredentialIdentity alloc]
            initWithRelyingPartyIdentifier:identifier
                                  userName:user
                              credentialID:credentialId
                                userHandle:userHandle
                          recordIdentifier:recordId];
        [identities addObject:pkIdentity];
      }
      continue;
    }

    if (!recordId.length) recordId = [NSString stringWithFormat:@"vk-%@|%@", identifier, user];
    ASCredentialServiceIdentifier *serviceId = [[ASCredentialServiceIdentifier alloc]
        initWithIdentifier:identifier type:ASCredentialServiceIdentifierTypeDomain];
    ASPasswordCredentialIdentity *pwIdentity = [[ASPasswordCredentialIdentity alloc]
        initWithServiceIdentifier:serviceId user:user recordIdentifier:recordId];
    [identities addObject:pwIdentity];

    if (totpSecret.length > 0) {
      if (@available(iOS 18.0, *)) {
        ASOneTimeCodeCredentialIdentity *otcIdentity = [[ASOneTimeCodeCredentialIdentity alloc]
            initWithServiceIdentifier:serviceId label:user recordIdentifier:[recordId stringByAppendingString:@"-totp"]];
        [identities addObject:otcIdentity];
      }
    }
  }

  if (identities.count == 0) {
    resolve(@YES);
    return;
  }

  ASCredentialIdentityStore *store = [ASCredentialIdentityStore sharedStore];
  [store replaceCredentialIdentitiesWithIdentities:(NSArray *)identities completion:^(BOOL success, NSError * _Nullable error) {
    resolve(success ? @YES : @NO);
  }];
}

@end
