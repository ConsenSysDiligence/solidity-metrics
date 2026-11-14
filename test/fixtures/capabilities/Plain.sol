// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

contract Plain {
    uint256 private value;

    function set(uint256 v) external {
        value = v;
    }
}
