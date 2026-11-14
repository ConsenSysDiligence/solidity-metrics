pragma solidity ^0.4.24;

// pre-0.5: named constructor, var, throw, suicide, sha3, call.value, constant functions
contract Legacy {
    address owner;
    mapping(address => uint) balances;

    function Legacy() public {
        owner = msg.sender;
    }

    function deposit() public payable {
        balances[msg.sender] += msg.value;
    }

    function withdraw(uint amount) public {
        if (balances[msg.sender] < amount) throw;
        balances[msg.sender] -= amount;
        require(msg.sender.call.value(amount)());
    }

    function id(bytes data) public constant returns (bytes32) {
        var h = sha3(data);
        return h;
    }

    function kill() public {
        if (msg.sender == owner) suicide(owner);
    }
}
