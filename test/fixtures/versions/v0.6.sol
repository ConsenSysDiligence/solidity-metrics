// SPDX-License-Identifier: MIT
pragma solidity ^0.6.12;

// 0.6: abstract, virtual/override, receive/fallback, try/catch, call{value}, new C{salt}
abstract contract Ownable {
    address public owner;

    function transferOwnership(address to) public virtual;
}

contract Child {}

contract Wallet is Ownable {
    receive() external payable {}

    fallback() external payable {}

    function transferOwnership(address to) public override {
        owner = to;
    }

    function forward(address payable to) external {
        (bool ok, ) = to.call{value: address(this).balance}("");
        require(ok);
    }

    function deploy(bytes32 salt) external returns (Child) {
        return new Child{salt: salt}();
    }

    function probe(Wallet other) external returns (bool) {
        try other.ping() returns (uint256) {
            return true;
        } catch Error(string memory) {
            return false;
        } catch (bytes memory) {
            return false;
        }
    }

    function ping() external pure returns (uint256) {
        return 1;
    }
}
