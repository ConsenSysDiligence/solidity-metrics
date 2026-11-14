pragma solidity ^0.5.17;
pragma experimental ABIEncoderV2;

// 0.5: address payable, explicit data locations, emit, abi.encodePacked, send
interface IVault {
    function balanceOf(address who) external view returns (uint256);
}

library Math {
    function max(uint256 a, uint256 b) internal pure returns (uint256) {
        return a >= b ? a : b;
    }
}

contract Vault is IVault {
    using Math for uint256;

    event Paid(address indexed to, uint256 amount);

    mapping(address => uint256) private balances;

    constructor() public {}

    function balanceOf(address who) external view returns (uint256) {
        return balances[who];
    }

    function pay(address payable to, uint256 amount) external {
        require(to.send(amount), "send failed");
        emit Paid(to, amount);
    }

    function digest(string calldata s) external pure returns (bytes32) {
        return keccak256(abi.encodePacked(s));
    }

    function staticProbe(address t) external view returns (bool ok) {
        (ok, ) = t.staticcall("");
    }
}
