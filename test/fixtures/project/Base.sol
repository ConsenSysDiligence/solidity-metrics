// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

abstract contract Base {
    address public owner;

    function version() public pure virtual returns (string memory);
}

contract Helper {
    function ping() external pure returns (uint256) {
        return 1;
    }
}
