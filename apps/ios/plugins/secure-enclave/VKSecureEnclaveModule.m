// VKSecureEnclaveModule: wraps vault secrets (master key, master password) with a
// Secure Enclave P-256 key, so that they never sit in clear text in the Keychain.
//
// Design (C7, option A, decided 2026-10-27):
// - One permanent P-256 key in the Secure Enclave, private key protected by
//   biometryCurrentSet (the key is invalidated if biometrics change).
// - encrypt: ECIES against the PUBLIC key. No prompt, so saving never needs biometrics.
// - decrypt: uses the PRIVATE key through an LAContext already authenticated once,
//   so a biometric unlock prompts once.
// The module only handles opaque base64 blobs; it never sees a plaintext key outside the call.

#import <React/RCTBridgeModule.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <Security/Security.h>

static NSString *const kVKSEKeyTag = @"com.vaultkeepr.vault.envelope.se";
// A macro, not a static const: the SDK constants are extern CFStringRef symbols, which are not
// compile-time constants, so `static ... = kSec...` fails with "initializer element is not a compile-time constant".
#define kVKSEAlgorithm kSecKeyAlgorithmECIESEncryptionCofactorVariableIVX963SHA256AESGCM

@interface VKSecureEnclaveModule : NSObject <RCTBridgeModule>
@end

@implementation VKSecureEnclaveModule

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup {
    return NO;
}

// Looks up the private key of the Secure Enclave, or nil if it does not exist.
+ (SecKeyRef)_privateKeyWithContext:(LAContext *)context CF_RETURNS_RETAINED {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassKey,
        (__bridge id)kSecAttrApplicationTag: [kVKSEKeyTag dataUsingEncoding:NSUTF8StringEncoding],
        (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
        (__bridge id)kSecReturnRef: @YES,
        (__bridge id)kSecUseAuthenticationContext: context ?: [LAContext new],
        (__bridge id)kSecUseOperationPrompt: @"VaultKeepR"
    };
    CFTypeRef item = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &item);
    if (status != errSecSuccess || item == NULL) return NULL;
    return (SecKeyRef)item;
}

// Creates the Secure Enclave key if it does not exist yet. Idempotent.
RCT_EXPORT_METHOD(ensureKey:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    SecKeyRef existing = [VKSecureEnclaveModule _privateKeyWithContext:nil];
    if (existing) {
        CFRelease(existing);
        resolve(@YES);
        return;
    }

    CFErrorRef error = NULL;
    SecAccessControlRef access = SecAccessControlCreateWithFlags(
        kCFAllocatorDefault,
        kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        kSecAccessControlPrivateKeyUsage | kSecAccessControlBiometryCurrentSet,
        &error);
    if (!access) {
        reject(@"se_access_control", @"Secure Enclave access control unavailable", (__bridge_transfer NSError *)error);
        return;
    }

    NSDictionary *attributes = @{
        (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeECSECPrimeRandom,
        (__bridge id)kSecAttrKeySizeInBits: @256,
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave,
        (__bridge id)kSecPrivateKeyAttrs: @{
            (__bridge id)kSecAttrIsPermanent: @YES,
            (__bridge id)kSecAttrApplicationTag: [kVKSEKeyTag dataUsingEncoding:NSUTF8StringEncoding],
            (__bridge id)kSecAttrAccessControl: (__bridge_transfer id)access
        }
    };

    SecKeyRef key = SecKeyCreateRandomKey((__bridge CFDictionaryRef)attributes, &error);
    if (!key) {
        reject(@"se_create_key", @"Secure Enclave key creation failed", (__bridge_transfer NSError *)error);
        return;
    }
    CFRelease(key);
    resolve(@YES);
}

// Encrypts base64 plaintext to base64 ECIES ciphertext with the public key: no prompt.
RCT_EXPORT_METHOD(encrypt:(NSString *)plainBase64
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    SecKeyRef priv = [VKSecureEnclaveModule _privateKeyWithContext:nil];
    if (!priv) {
        reject(@"se_missing_key", @"Secure Enclave key not found; call ensureKey first", nil);
        return;
    }
    SecKeyRef pub = SecKeyCopyPublicKey(priv);
    CFRelease(priv);
    if (!pub) {
        reject(@"se_public_key", @"Secure Enclave public key unavailable", nil);
        return;
    }

    NSData *plain = [[NSData alloc] initWithBase64EncodedString:plainBase64 options:0];
    if (!plain) {
        CFRelease(pub);
        reject(@"se_bad_input", @"plaintext is not valid base64", nil);
        return;
    }

    CFErrorRef error = NULL;
    NSData *cipher = (__bridge_transfer NSData *)SecKeyCreateEncryptedData(pub, kVKSEAlgorithm, (__bridge CFDataRef)plain, &error);
    CFRelease(pub);
    if (!cipher) {
        reject(@"se_encrypt", @"ECIES encryption failed", (__bridge_transfer NSError *)error);
        return;
    }
    resolve([cipher base64EncodedStringWithOptions:0]);
}

// Decrypts base64 ECIES ciphertext with the private key. The prompt is shown by the system
// when the key is used (biometryCurrentSet). `reason` is the localised prompt text.
RCT_EXPORT_METHOD(decrypt:(NSString *)cipherBase64
                  reason:(NSString *)reason
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    NSData *cipher = [[NSData alloc] initWithBase64EncodedString:cipherBase64 options:0];
    if (!cipher) {
        reject(@"se_bad_input", @"ciphertext is not valid base64", nil);
        return;
    }

    LAContext *context = [LAContext new];
    context.localizedReason = reason ?: @"VaultKeepR";
    SecKeyRef priv = [VKSecureEnclaveModule _privateKeyWithContext:context];
    if (!priv) {
        reject(@"se_missing_key", @"Secure Enclave key not found or biometrics changed", nil);
        return;
    }

    CFErrorRef error = NULL;
    NSData *plain = (__bridge_transfer NSData *)SecKeyCreateDecryptedData(priv, kVKSEAlgorithm, (__bridge CFDataRef)cipher, &error);
    CFRelease(priv);
    if (!plain) {
        reject(@"se_decrypt", @"ECIES decryption failed (cancelled or invalidated)", (__bridge_transfer NSError *)error);
        return;
    }
    resolve([plain base64EncodedStringWithOptions:0]);
}

// Removes the Secure Enclave key (on reset or when biometrics are turned off).
RCT_EXPORT_METHOD(deleteKey:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
{
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassKey,
        (__bridge id)kSecAttrApplicationTag: [kVKSEKeyTag dataUsingEncoding:NSUTF8StringEncoding],
        (__bridge id)kSecAttrTokenID: (__bridge id)kSecAttrTokenIDSecureEnclave
    };
    OSStatus status = SecItemDelete((__bridge CFDictionaryRef)query);
    if (status == errSecSuccess || status == errSecItemNotFound) {
        resolve(@YES);
    } else {
        reject(@"se_delete", [NSString stringWithFormat:@"SecItemDelete failed: %d", (int)status], nil);
    }
}

@end
