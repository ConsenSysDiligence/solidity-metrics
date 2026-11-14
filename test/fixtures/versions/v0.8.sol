// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

// 0.8.x: custom errors, UDVTs with global using-for and operators (0.8.19),
// file-level functions/events (0.8.22), unchecked, memory-safe assembly,
// abi.encodeCall, require with custom error (0.8.26)
type Price is uint256;

using {add as +} for Price global;

function add(Price a, Price b) pure returns (Price) {
    return Price.wrap(Price.unwrap(a) + Price.unwrap(b));
}

error Unauthorized(address caller);

event Transferred(address indexed from, address indexed to);

interface IReceiver {
    function onReceive(uint256 amount) external;
}

contract Modern {
    address public immutable owner;
    uint256 lock;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, Unauthorized(msg.sender));
        _;
    }

    function total(Price a, Price b) external pure returns (Price) {
        return a + b;
    }

    function bump(uint256 x) external pure returns (uint256) {
        unchecked {
            return x + 1;
        }
    }

    function notify(IReceiver r) external onlyOwner {
        if (lock != 0) revert Unauthorized(msg.sender);
        lock = 1;
        (bool ok, ) = address(r).call(abi.encodeCall(IReceiver.onReceive, (1)));
        require(ok);
        lock = 0;
        emit Transferred(msg.sender, address(r));
    }

    function size(address a) external view returns (uint256 s) {
        assembly ("memory-safe") {
            s := extcodesize(a)
        }
    }
}
