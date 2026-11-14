// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;
pragma experimental ABIEncoderV2;

contract Child {}

contract Everything {
    function receiveFunds() external payable {}

    function sendEth(address payable to) external {
        to.transfer(1);
    }

    function lowLevel(address target) external returns (bool ok) {
        (ok, ) = target.call(abi.encodeWithSignature("f()"));
    }

    function delegate(address target) external returns (bool ok) {
        (ok, ) = target.delegatecall("");
    }

    function hash(bytes memory data) external pure returns (bytes32) {
        return keccak256(data);
    }

    function recover(bytes32 h, uint8 v, bytes32 r, bytes32 s) external pure returns (address) {
        return ecrecover(h, v, r, s);
    }

    function deploy() external returns (Child) {
        return new Child();
    }

    function tryIt(Everything other) external {
        try other.hash("") returns (bytes32) {} catch {}
    }

    function uncheckedMath(uint256 a) external pure returns (uint256) {
        unchecked { return a + 1; }
    }

    function kill(address payable to) external {
        selfdestruct(to);
    }

    function inlineAsm() external pure returns (uint256 x) {
        assembly { x := 1 }
    }
}
