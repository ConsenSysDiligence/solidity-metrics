// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./Base.sol";

interface IToken {
    function transfer(address to, uint256 amount) external returns (bool);
}

library SafeMath {
    function add(uint256 a, uint256 b) internal pure returns (uint256) {
        return a + b;
    }
}

contract Token is Base, IToken {
    uint256 public totalSupply;
    mapping(address => uint256) balances;

    function transfer(address to, uint256 amount) external override returns (bool) {
        balances[msg.sender] -= amount;
        balances[to] = SafeMath.add(balances[to], amount);
        return true;
    }

    function deposit() public payable {
        assembly {
            let x := callvalue()
        }
    }

    function version() public pure override returns (string memory) {
        return "1";
    }
}
