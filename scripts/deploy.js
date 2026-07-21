const hre = require("hardhat");
const { ethers } = hre;

async function main() {
  console.log("Deploying EventTicket contract...\n");
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "MATIC\n");

  const organiserWallet = deployer.address;
  const resaleCapPercent = 110;
  const royaltyPercent = 5;
  const isSoulbound = false;

  const EventTicket = await ethers.getContractFactory("EventTicket");
  const contract = await EventTicket.deploy(organiserWallet, resaleCapPercent, royaltyPercent, isSoulbound);
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  console.log("EventTicket deployed to:", address);
  console.log("\n── Deployment parameters ───────────────────");
  console.log("  Organiser wallet:  ", organiserWallet);
  console.log("  Resale cap:        ", resaleCapPercent + "%");
  console.log("  Royalty:           ", royaltyPercent + "%");
  console.log("  Soulbound:         ", isSoulbound);
  console.log("────────────────────────────────────────────\n");

  const eventId = 1;
  const eventName = "Demo Music Festival 2026";
  const eventDate = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;

  await (await contract.createEvent(eventId, eventName, eventDate)).wait();
  console.log("Event created:", eventName);
  await (await contract.setZoneCapacity(eventId, "GA", 500)).wait();
  console.log("Zone: GA (500 tickets)");
  await (await contract.setZoneCapacity(eventId, "VIP", 100)).wait();
  console.log("Zone: VIP (100 tickets)");

  console.log("\n✅ Setup complete!");
  console.log("Add to your .env: CONTRACT_ADDRESS=" + address);
  console.log("\nTo verify:\nnpx hardhat verify --network amoy", address, `"${organiserWallet}"`, resaleCapPercent, royaltyPercent, isSoulbound);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
