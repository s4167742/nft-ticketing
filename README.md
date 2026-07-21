# NFT Event Ticketing System

A blockchain-based event ticketing system built with Solidity and Hardhat. Each ticket is an ERC-721 NFT with enforced resale price caps, automatic royalty distribution, and tamper-proof ownership verification.

Built as the practical implementation of the conceptual design from RMIT INTE2627 Assignment 3.

---

## Features

- **ERC-721 NFT tickets** — each seat is a unique, verifiable on-chain token
- **Resale price caps** — smart contract enforces maximum resale price (default: 110% of face value)
- **Automatic royalties** — 5% of every secondary sale forwarded to organiser wallet
- **Gate verification** — `verifyTicket()` checks ownership + unused status without a central API
- **Soulbound mode** — tickets can be made non-transferable for select events
- **Admin revocation** — emergency burn function with on-chain reason logging
- **Role-based access control** — `MINTER_ROLE`, `GATE_ROLE`, `ADMIN_ROLE` via OpenZeppelin

---

## Tech Stack

| Layer | Technology |
|---|---|
| Smart contract | Solidity 0.8.20 |
| Framework | Hardhat |
| Token standard | ERC-721 (OpenZeppelin) |
| Access control | OpenZeppelin AccessControl |
| Testnet | Polygon Amoy |
| Metadata storage | IPFS (Pinata) |

---

## Project Structure

```
nft-ticketing/
├── contracts/
│   └── EventTicket.sol      # Main smart contract
├── scripts/
│   └── deploy.js            # Deployment script
├── test/
│   └── EventTicket.test.js  # Full test suite
├── .env.example             # Environment variable template
├── hardhat.config.js        # Hardhat configuration
└── README.md
```

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env
```

Edit `.env` and fill in:
- `PRIVATE_KEY` — your MetaMask wallet private key (use a dedicated deployment wallet)
- `POLYGON_AMOY_RPC_URL` — get a free RPC URL from [Alchemy](https://www.alchemy.com)
- `POLYGONSCAN_API_KEY` — get a free key from [Polygonscan](https://polygonscan.com/register)

### 3. Get testnet MATIC

Get free Amoy testnet MATIC from the faucet:
- https://faucet.polygon.technology

### 4. Run tests locally

```bash
npx hardhat test
```

### 5. Deploy to Polygon Amoy testnet

```bash
npx hardhat run scripts/deploy.js --network amoy
```

Save the deployed contract address in your `.env` as `CONTRACT_ADDRESS`.

### 6. Verify on Polygonscan (optional)

```bash
npx hardhat verify --network amoy <CONTRACT_ADDRESS> "<ORGANISER_WALLET>" 110 5 false
```

---

## Contract Overview

### Roles

| Role | Who holds it | What they can do |
|---|---|---|
| `MINTER_ROLE` | Event organiser | Create events, configure zones, mint tickets |
| `GATE_ROLE` | Venue gate staff | Call `markUsed()` to scan tickets |
| `ADMIN_ROLE` | Platform admin | Call `revokeTicket()` to burn tickets |

### Key Functions

| Function | Role required | Description |
|---|---|---|
| `createEvent()` | MINTER_ROLE | Register a new event with date |
| `setZoneCapacity()` | MINTER_ROLE | Set ticket capacity per zone |
| `mintTicket()` | MINTER_ROLE | Mint a new NFT ticket to a buyer |
| `resellTicket()` | Token owner | Resell with price cap + royalty enforcement |
| `verifyTicket()` | Public (read) | Check if ticket is valid for entry |
| `markUsed()` | GATE_ROLE | Mark ticket as scanned at gate |
| `revokeTicket()` | ADMIN_ROLE | Burn a ticket with audit reason |
| `getTicketInfo()` | Public (read) | Get full ticket details in one call |

### Resale Logic

Resale goes through `resellTicket()` rather than standard ERC-721 `transferFrom()`. This allows the contract to:
1. Check the sale price does not exceed `priceAtMint * resaleCapPercent / 100`
2. Forward `royaltyPercent`% of the sale to `organiserWallet` automatically
3. Transfer the remaining proceeds to the seller
4. Update ownership on-chain

Standard `transferFrom()` and `safeTransferFrom()` are blocked and will revert.

---

## Running Tests

```bash
# Run all tests
npx hardhat test

# Run with gas report
REPORT_GAS=true npx hardhat test

# Run a specific test file
npx hardhat test test/EventTicket.test.js
```

---

## Roadmap

- [ ] Step 2: Deploy to Polygon Amoy testnet
- [ ] Step 3: React frontend (connect wallet, buy/view/resell tickets)
- [ ] Step 4: IPFS metadata upload via Pinata

---

## License

MIT
