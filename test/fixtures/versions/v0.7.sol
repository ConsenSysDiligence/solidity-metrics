// SPDX-License-Identifier: MIT
pragma solidity ^0.7.6;

// 0.7: constructor without visibility, gwei, call{gas}, immutable, delegatecall proxy
contract Proxy {
    address public immutable implementation;
    uint256 public constant FEE = 1 gwei;

    constructor(address impl) {
        implementation = impl;
    }

    fallback() external payable {
        (bool ok, ) = implementation.delegatecall{gas: gasleft()}(msg.data);
        require(ok);
    }

    function sig(bytes32 h, uint8 v, bytes32 r, bytes32 s) external pure returns (address) {
        return ecrecover(h, v, r, s);
    }
}
