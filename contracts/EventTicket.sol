// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title EventTicket
 * @notice NFT-based event ticketing system (gas-optimised for testnet)
 */
contract EventTicket is ERC721URIStorage, Ownable {

    address payable public organiserWallet;
    uint256 public resaleCapPercent;
    uint256 public royaltyPercent;
    bool public isSoulbound;

    mapping(uint256 => bool)    public isUsed;
    mapping(uint256 => uint256) public priceAtMint;
    mapping(uint256 => uint256) public transferCount;
    mapping(uint256 => mapping(string => uint256)) public mintedPerZone;
    mapping(uint256 => mapping(string => uint256)) public zoneCapacity;
    mapping(uint256 => uint256) public eventDate;
    mapping(uint256 => string)  public eventName;

    mapping(address => bool) public isMinter;
    mapping(address => bool) public isGate;
    mapping(address => bool) public isAdmin;

    event TicketMinted(uint256 indexed tokenId, address indexed to, uint256 indexed eventId, string zone, uint256 priceWei);
    event TicketTransferred(uint256 indexed tokenId, address indexed from, address indexed to, uint256 salePrice);
    event TicketScanned(uint256 indexed tokenId, uint256 timestamp);
    event TicketRevoked(uint256 indexed tokenId, string reason);
    event EventCreated(uint256 indexed eventId, string name, uint256 date);

    modifier onlyMinter()    { require(isMinter[msg.sender], "Not a minter"); _; }
    modifier onlyGate()      { require(isGate[msg.sender],   "Not gate staff"); _; }
    modifier onlyAdminRole() { require(isAdmin[msg.sender],  "Not an admin"); _; }

    constructor(
        address payable _organiserWallet,
        uint256 _resaleCapPercent,
        uint256 _royaltyPercent,
        bool _isSoulbound
    ) ERC721("EventTicket", "ETKT") {
        _transferOwnership(msg.sender);
        require(_organiserWallet != address(0), "Invalid wallet");
        require(_resaleCapPercent >= 100, "Cap must be >= 100%");
        require(_royaltyPercent <= 20, "Royalty too high");

        organiserWallet  = _organiserWallet;
        resaleCapPercent = _resaleCapPercent;
        royaltyPercent   = _royaltyPercent;
        isSoulbound      = _isSoulbound;

        isMinter[msg.sender] = true;
        isGate[msg.sender]   = true;
        isAdmin[msg.sender]  = true;
    }

    function grantMinter(address a) external onlyOwner { isMinter[a] = true; }
    function grantGate(address a)   external onlyOwner { isGate[a]   = true; }
    function grantAdmin(address a)  external onlyOwner { isAdmin[a]  = true; }

    function createEvent(uint256 eventId, string calldata name, uint256 date) external onlyMinter {
        require(eventDate[eventId] == 0, "Event already exists");
        require(date > block.timestamp,  "Date must be future");
        eventDate[eventId] = date;
        eventName[eventId] = name;
        emit EventCreated(eventId, name, date);
    }

    function setZoneCapacity(uint256 eventId, string calldata zone, uint256 capacity) external onlyMinter {
        require(eventDate[eventId] > 0, "Event does not exist");
        zoneCapacity[eventId][zone] = capacity;
    }

    function mintTicket(
        address to,
        uint256 tokenId,
        string calldata uri,
        uint256 eventId,
        string calldata zone,
        uint256 priceWei
    ) external onlyMinter {
        require(to != address(0),                    "Invalid recipient");
        require(eventDate[eventId] > 0,              "Event does not exist");
        require(block.timestamp < eventDate[eventId],"Event has already passed");
        require(zoneCapacity[eventId][zone] > 0,     "Zone not configured");
        require(mintedPerZone[eventId][zone] < zoneCapacity[eventId][zone], "Zone is sold out");
        require(priceWei > 0,                        "Price must be > 0");

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);

        priceAtMint[tokenId]   = priceWei;
        isUsed[tokenId]        = false;
        transferCount[tokenId] = 0;
        mintedPerZone[eventId][zone]++;

        emit TicketMinted(tokenId, to, eventId, zone, priceWei);
    }

    function resellTicket(address from, address payable to, uint256 tokenId) external payable {
        require(!isSoulbound,             "Non-transferable");
        require(!isUsed[tokenId],         "Ticket already used");
        require(ownerOf(tokenId) == from, "Seller not owner");
        require(
            msg.sender == from ||
            getApproved(tokenId) == msg.sender ||
            isApprovedForAll(from, msg.sender),
            "Not authorised"
        );

        uint256 maxPrice = (priceAtMint[tokenId] * resaleCapPercent) / 100;
        require(msg.value > 0,         "Must send ETH");
        require(msg.value <= maxPrice, "Exceeds resale cap");

        uint256 royalty = (msg.value * royaltyPercent) / 100;
        if (royalty > 0) organiserWallet.transfer(royalty);
        payable(from).transfer(msg.value - royalty);

        _transfer(from, to, tokenId);
        transferCount[tokenId]++;

        emit TicketTransferred(tokenId, from, to, msg.value);
    }

    function verifyTicket(uint256 tokenId, address claimedOwner) external view returns (bool) {
        if (!_exists(tokenId)) return false;
        return ownerOf(tokenId) == claimedOwner && !isUsed[tokenId];
    }

    function markUsed(uint256 tokenId) external onlyGate {
        require(_exists(tokenId), "Token does not exist");
        require(!isUsed[tokenId], "Already scanned");
        isUsed[tokenId] = true;
        emit TicketScanned(tokenId, block.timestamp);
    }

    function revokeTicket(uint256 tokenId, string calldata reason) external onlyAdminRole {
        require(_exists(tokenId),         "Token does not exist");
        require(bytes(reason).length > 0, "Reason required");
        emit TicketRevoked(tokenId, reason);
        _burn(tokenId);
    }

    function getTicketInfo(uint256 tokenId) external view returns (
        address owner, bool used, uint256 price, uint256 resales, string memory uri
    ) {
        require(_exists(tokenId), "Token does not exist");
        return (ownerOf(tokenId), isUsed[tokenId], priceAtMint[tokenId], transferCount[tokenId], tokenURI(tokenId));
    }

    function getRemainingCapacity(uint256 eventId, string calldata zone) external view returns (uint256) {
        return zoneCapacity[eventId][zone] - mintedPerZone[eventId][zone];
    }

    function _exists(uint256 tokenId) internal view override returns (bool) {
        return _ownerOf(tokenId) != address(0);
    }

    function transferFrom(address, address, uint256) public pure override(ERC721, IERC721) {
        revert("Use resellTicket()");
    }

    function safeTransferFrom(address, address, uint256, bytes memory) public pure override(ERC721, IERC721) {
        revert("Use resellTicket()");
    }
}