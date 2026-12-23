
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/VaultKeeperFragments.sol";

contract VaultKeeperFragmentsTest is Test {
    VaultKeeperFragments public fragments;
    address public user1 = makeAddr("user1");
    address public user2 = makeAddr("user2");
    bytes32 public constant LOOKUP_HASH = keccak256("test-recovery-id");
    bytes public constant PAYLOAD_1 = hex"deadbeef01020304";
    bytes public constant PAYLOAD_2 = hex"cafe0102aabb";


    event FragmentStored(bytes32 indexed lookupIdHash, address indexed owner);
    event FragmentUpdated(bytes32 indexed lookupIdHash, address indexed owner);
    event FragmentDeleted(bytes32 indexed lookupIdHash, address indexed owner);

    function setUp() public {
        fragments = new VaultKeeperFragments();
    }



    function test_storeFragment_createsNew() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_1);
        assertTrue(fragments.hasFragment(LOOKUP_HASH));
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), user1);
    }

    function test_storeFragment_emitsStoredEvent() public {
        vm.prank(user1);
        vm.expectEmit(true, true, false, false);
        emit FragmentStored(LOOKUP_HASH, user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);
    }



    function test_storeFragment_ownerCanUpdate() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), user1);
    }

    function test_storeFragment_updateEmitsUpdatedEvent() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user1);
        vm.expectEmit(true, true, false, false);
        emit FragmentUpdated(LOOKUP_HASH, user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);
    }

    function test_storeFragment_nonOwnerCannotUpdate() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user2);
        vm.expectRevert(VaultKeeperFragments.NotFragmentOwner.selector);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);
    }



    function test_storeFragment_revertsOnEmptyPayload() public {
        vm.prank(user1);
        vm.expectRevert(VaultKeeperFragments.InvalidPayload.selector);
        fragments.storeFragment(LOOKUP_HASH, "");
    }

    function test_storeFragment_revertsOnTooLargePayload() public {
        bytes memory bigPayload = new bytes(1025);
        vm.prank(user1);
        vm.expectRevert(VaultKeeperFragments.InvalidPayload.selector);
        fragments.storeFragment(LOOKUP_HASH, bigPayload);
    }

    function test_storeFragment_acceptsMaxPayload() public {
        bytes memory maxPayload = new bytes(1024);
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, maxPayload);
        assertEq(fragments.getFragment(LOOKUP_HASH).length, 1024);
    }



    function test_deleteFragment_ownerCanDelete() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user1);
        fragments.deleteFragment(LOOKUP_HASH);

        assertFalse(fragments.hasFragment(LOOKUP_HASH));
        assertEq(fragments.getFragment(LOOKUP_HASH).length, 0);
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), address(0));
    }

    function test_deleteFragment_emitsDeletedEvent() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user1);
        vm.expectEmit(true, true, false, false);
        emit FragmentDeleted(LOOKUP_HASH, user1);
        fragments.deleteFragment(LOOKUP_HASH);
    }

    function test_deleteFragment_nonOwnerCannotDelete() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user2);
        vm.expectRevert(VaultKeeperFragments.NotFragmentOwner.selector);
        fragments.deleteFragment(LOOKUP_HASH);
    }

    function test_deleteFragment_revertsIfNotFound() public {
        vm.prank(user1);
        vm.expectRevert(VaultKeeperFragments.FragmentNotFound.selector);
        fragments.deleteFragment(LOOKUP_HASH);
    }

    function test_deleteFragment_thenRestore() public {

        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        vm.prank(user1);
        fragments.deleteFragment(LOOKUP_HASH);


        vm.prank(user2);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), user2);
    }



    function test_getFragment_returnsEmptyForUnknown() public view {
        bytes memory result = fragments.getFragment(keccak256("unknown"));
        assertEq(result.length, 0);
    }

    function test_hasFragment_returnsFalseForUnknown() public view {
        assertFalse(fragments.hasFragment(keccak256("unknown")));
    }

    function test_getFragmentOwner_returnsZeroForUnknown() public view {
        assertEq(fragments.getFragmentOwner(keccak256("unknown")), address(0));
    }



    function test_pause_blocksStore() public {
        fragments.pause();

        vm.prank(user1);
        vm.expectRevert("Pausable: paused");
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);
    }

    function test_pause_blocksDelete() public {

        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);

        fragments.pause();

        vm.prank(user1);
        vm.expectRevert("Pausable: paused");
        fragments.deleteFragment(LOOKUP_HASH);
    }

    function test_unpause_allowsOperations() public {
        fragments.pause();
        fragments.unpause();

        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);
        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_1);
    }

    function test_pause_onlyOwner() public {
        vm.prank(user1);
        vm.expectRevert("Ownable: caller is not the owner");
        fragments.pause();
    }



    function test_multipleFragments_independent() public {
        bytes32 hash1 = keccak256("id-1");
        bytes32 hash2 = keccak256("id-2");

        vm.prank(user1);
        fragments.storeFragment(hash1, PAYLOAD_1);

        vm.prank(user2);
        fragments.storeFragment(hash2, PAYLOAD_2);

        assertEq(fragments.getFragment(hash1), PAYLOAD_1);
        assertEq(fragments.getFragmentOwner(hash1), user1);
        assertEq(fragments.getFragment(hash2), PAYLOAD_2);
        assertEq(fragments.getFragmentOwner(hash2), user2);
    }



    bytes32 constant EIP712_DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );

    function _metaDigest(bytes32 lookupIdHash, bytes memory encryptedPayload, address owner, uint256 nonce)
        internal
        view
        returns (bytes32)
    {
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("StoreFragmentMeta(bytes32 lookupIdHash,bytes encryptedPayload,address owner,uint256 nonce)"),
                lookupIdHash,
                keccak256(encryptedPayload),
                owner,
                nonce
            )
        );
        bytes32 domainSeparator = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                keccak256(bytes("VaultKeeperFragments")),
                keccak256(bytes("2")),
                block.chainid,
                address(fragments)
            )
        );
        return keccak256(abi.encodePacked(hex"1901", domainSeparator, structHash));
    }

    function _metaSig(uint256 ownerKey, bytes32 lookupIdHash, bytes memory payload, address owner, uint256 nonce)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = _metaDigest(lookupIdHash, payload, owner, nonce);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ownerKey, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_storeFragmentMeta_storesWithValidSignature() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        bytes32 digest = _metaDigest(LOOKUP_HASH, PAYLOAD_1, owner, 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ownerKey, digest);

        vm.expectEmit(true, true, false, false);
        emit FragmentStored(LOOKUP_HASH, owner);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, abi.encodePacked(r, s, v));

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_1);
        assertTrue(fragments.hasFragment(LOOKUP_HASH));
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), owner);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 1);
    }

    function test_storeFragmentMeta_ownerCanUpdateViaSignature() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        bytes32 digest1 = _metaDigest(LOOKUP_HASH, PAYLOAD_1, owner, 0);
        (uint8 v1, bytes32 r1, bytes32 s1) = vm.sign(ownerKey, digest1);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, abi.encodePacked(r1, s1, v1));

        bytes32 digest2 = _metaDigest(LOOKUP_HASH, PAYLOAD_2, owner, 1);
        (uint8 v2, bytes32 r2, bytes32 s2) = vm.sign(ownerKey, digest2);
        vm.expectEmit(true, true, false, false);
        emit FragmentUpdated(LOOKUP_HASH, owner);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_2, owner, 1, abi.encodePacked(r2, s2, v2));

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);
        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), owner);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 2);
    }

    function test_storeFragmentMeta_rejectsWrongSigner() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        uint256 impostorKey = 0xB0B;

        bytes32 digest = _metaDigest(LOOKUP_HASH, PAYLOAD_1, owner, 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(impostorKey, digest);

        vm.expectRevert(VaultKeeperFragments.InvalidSignature.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, abi.encodePacked(r, s, v));
    }

    function test_storeFragmentMeta_rejectsTamperedPayload() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        bytes32 digest = _metaDigest(LOOKUP_HASH, PAYLOAD_1, owner, 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ownerKey, digest);

        vm.expectRevert(VaultKeeperFragments.InvalidSignature.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_2, owner, 0, abi.encodePacked(r, s, v));
    }

    function test_storeFragmentMeta_replayAfterRotationReverts() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 0));
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_2, owner, 1, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_2, owner, 1));

        // Replaying the pre-rotation signature must fail: the slot nonce moved on.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 0));

        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);
    }

    function test_storeFragmentMeta_revertsOnWrongNonce() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        // Signature is valid for nonce 7, but the slot is still at nonce 0.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 7, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 7));

        assertFalse(fragments.hasFragment(LOOKUP_HASH));
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 0);
    }

    function test_storeFragmentMeta_payloadBoundsUnchanged() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        vm.expectRevert(VaultKeeperFragments.InvalidPayload.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, "", owner, 0, _metaSig(ownerKey, LOOKUP_HASH, "", owner, 0));

        bytes memory bigPayload = new bytes(1025);
        vm.expectRevert(VaultKeeperFragments.InvalidPayload.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, bigPayload, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, bigPayload, owner, 0));

        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 0);
    }

    function test_fragmentNonce_independentAcrossLookupIdsAndOwners() public {
        uint256 ownerKey1 = 0xA11CE;
        uint256 ownerKey2 = 0xB0B;
        address owner1 = vm.addr(ownerKey1);
        address owner2 = vm.addr(ownerKey2);
        bytes32 hash1 = keccak256("id-1");
        bytes32 hash2 = keccak256("id-2");

        fragments.storeFragmentMeta(hash1, PAYLOAD_1, owner1, 0, _metaSig(ownerKey1, hash1, PAYLOAD_1, owner1, 0));
        fragments.storeFragmentMeta(hash2, PAYLOAD_2, owner2, 0, _metaSig(ownerKey2, hash2, PAYLOAD_2, owner2, 0));

        // A second store on hash1 must not affect hash2's nonce.
        fragments.storeFragmentMeta(hash1, PAYLOAD_2, owner1, 1, _metaSig(ownerKey1, hash1, PAYLOAD_2, owner1, 1));

        assertEq(fragments.fragmentNonce(hash1), 2);
        assertEq(fragments.fragmentNonce(hash2), 1);

        // Owner2's original nonce-0 signature for hash2 is now stale.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(hash2, PAYLOAD_2, owner2, 0, _metaSig(ownerKey2, hash2, PAYLOAD_2, owner2, 0));
    }

    function test_storeFragment_directPathBumpsNonce() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        vm.prank(owner);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 1);

        // The direct rotation invalidates any outstanding nonce-0 meta signature.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 0));

        // A fresh signature over the current nonce still works.
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 1, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 1));
        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_1);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 2);
    }

    function test_deleteFragment_bumpsNonceAndBlocksReplay() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);

        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 0));

        vm.prank(owner);
        fragments.deleteFragment(LOOKUP_HASH);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 2);
        assertFalse(fragments.hasFragment(LOOKUP_HASH));

        // Delete + recreate cannot be replayed with pre-delete signatures.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 0));

        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_2, owner, 1, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_2, owner, 1));

        // Recreating with a fresh signature over the post-delete nonce works.
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_2, owner, 2, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_2, owner, 2));
        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 3);
    }

    // Known accepted griefing (reported 2026-11): a permissionless storeFragment
    // can front-run a pending storeFragmentMeta and claim the slot. No on-chain
    // fix exists — the first writer is self-chosen on both paths — so the product
    // mitigates client-side via waitForFragmentOwnership (packages/recovery):
    // read back getFragmentOwner after the store tx and re-run setup with a fresh
    // recoveryId on mismatch. Since the nonce lot the front-running direct store
    // also bumps the slot nonce, the victim's meta tx now reverts InvalidNonce
    // (stale signature) instead of NotFragmentOwner. This test documents the
    // behavior for triage.
    function test_storeFragment_frontRunClaimsSlot_knownGriefing() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        bytes32 digest = _metaDigest(LOOKUP_HASH, PAYLOAD_1, owner, 0);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(ownerKey, digest);

        vm.prank(user2);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);

        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 0, abi.encodePacked(r, s, v));

        assertEq(fragments.getFragmentOwner(LOOKUP_HASH), user2);
    }

    function test_storeFragment_ownerUpdateIncrementsNonce() public {
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_1);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 1);

        // Owner update through the direct path must increment too: any meta
        // signature issued over the previous nonce becomes stale.
        vm.prank(user1);
        fragments.storeFragment(LOOKUP_HASH, PAYLOAD_2);
        assertEq(fragments.fragmentNonce(LOOKUP_HASH), 2);
        assertEq(fragments.getFragment(LOOKUP_HASH), PAYLOAD_2);

        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 1, _metaSig(ownerKey, LOOKUP_HASH, PAYLOAD_1, owner, 1));
    }

    function test_storeFragmentMeta_invalidNonceCheckedBeforeSignatureRecovery() public {
        uint256 ownerKey = 0xA11CE;
        address owner = vm.addr(ownerKey);
        uint256 impostorKey = 0xB0B;

        // Wrong nonce AND a signature from the wrong key: the nonce check must
        // fire first (InvalidNonce), before any signature recovery happens.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        fragments.storeFragmentMeta(LOOKUP_HASH, PAYLOAD_1, owner, 7, _metaSig(impostorKey, LOOKUP_HASH, PAYLOAD_1, owner, 7));
    }

    // Client<->contract EIP-712 interop fixture. The signature below was
    // produced by the REAL client signer (packages/core/src/hiddenWallet.ts
    // signStoreFragmentMeta) over the domain {name: "VaultKeeperFragments",
    // version: "2", chainId: 8453, verifyingContract: FIXTURE_CONTRACT}; the
    // core unit test regenerates this exact signature and digest from the same
    // inputs, so the fixture cannot drift from the client code.
    address constant FIXTURE_CONTRACT = 0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E;
    bytes32 constant FIXTURE_LOOKUP = 0x40e6ab242d0029e7ffcb34a113ac594f71fe2d0d886aa9fceded938fad7e786a;
    address constant FIXTURE_OWNER = 0x1F4bF422Fe929577ED4A15Af05682470181fF243;
    bytes constant FIXTURE_PAYLOAD = hex"deadbeef01020304";
    bytes constant FIXTURE_SIG = hex"b6c51dc2c7270fd44bcfc7ed8c0c2c752aa2e5b13723dea203bf16d9d6a328e406425976cc288585021709b6093b22bfd5025ec071f4533dbfe8fbef2c58a6071c";
    bytes32 constant FIXTURE_DIGEST = 0x68262931b4becf09f26ad7ee1d3ab8b5ab1d529fb4a5ab0deb21d7246ebd5788;

    function test_storeFragmentMeta_acceptsRealClientSignature_interopFixture() public {
        VaultKeeperFragments deployed = new VaultKeeperFragments();
        vm.etch(FIXTURE_CONTRACT, address(deployed).code);
        vm.chainId(8453);
        VaultKeeperFragments f = VaultKeeperFragments(FIXTURE_CONTRACT);

        // The digest the client signed (viem hashTypedData over the full
        // domain, verifyingContract included) must equal the digest the
        // contract computes for itself.
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256("StoreFragmentMeta(bytes32 lookupIdHash,bytes encryptedPayload,address owner,uint256 nonce)"),
                FIXTURE_LOOKUP,
                keccak256(FIXTURE_PAYLOAD),
                FIXTURE_OWNER,
                0
            )
        );
        bytes32 domainSeparator = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                keccak256(bytes("VaultKeeperFragments")),
                keccak256(bytes("2")),
                block.chainid,
                FIXTURE_CONTRACT
            )
        );
        assertEq(keccak256(abi.encodePacked(hex"1901", domainSeparator, structHash)), FIXTURE_DIGEST);

        // The real client signature is accepted by the actual contract code.
        f.storeFragmentMeta(FIXTURE_LOOKUP, FIXTURE_PAYLOAD, FIXTURE_OWNER, 0, FIXTURE_SIG);
        assertEq(f.getFragmentOwner(FIXTURE_LOOKUP), FIXTURE_OWNER);
        assertEq(f.getFragment(FIXTURE_LOOKUP), FIXTURE_PAYLOAD);
        assertEq(f.fragmentNonce(FIXTURE_LOOKUP), 1);

        // Replaying that accepted signature reverts InvalidNonce.
        vm.expectRevert(VaultKeeperFragments.InvalidNonce.selector);
        f.storeFragmentMeta(FIXTURE_LOOKUP, FIXTURE_PAYLOAD, FIXTURE_OWNER, 0, FIXTURE_SIG);
    }
}
