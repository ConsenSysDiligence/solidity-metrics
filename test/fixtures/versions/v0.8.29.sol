// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

// 0.8.27+: transient storage; 0.8.29: custom storage layout base slot
contract Guarded layout at 0x1234 {
    uint256 transient locked;
    uint256 public counter;

    modifier nonReentrant() {
        require(locked == 0);
        locked = 1;
        _;
        locked = 0;
    }

    function increment() external nonReentrant {
        counter += 1;
    }
}
