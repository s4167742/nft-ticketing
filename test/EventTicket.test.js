const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("EventTicket", function () {
  let contract;
  let organiser, buyer1, buyer2, gateStaff, admin, stranger;

  const EVENT_ID = 1;
  const EVENT_NAME = "Test Music Festival";
  const TOKEN_ID = 1001;
  const ZONE = "GA";
  const ZONE_CAPACITY = 10;
  const TICKET_PRICE = ethers.parseEther("0.1");
  const IPFS_URI = "ipfs://QmTestCID123456789";
  let futureEventDate;

  beforeEach(async function () {
    [organiser, buyer1, buyer2, gateStaff, admin, stranger] = await ethers.getSigners();
    const EventTicket = await ethers.getContractFactory("EventTicket");
    contract = await EventTicket.deploy(organiser.address, 110, 5, false);
    await contract.waitForDeployment();
    await contract.grantGate(gateStaff.address);
await contract.grantAdmin(admin.address);
    futureEventDate = (await time.latest()) + 60 * 60 * 24 * 30;
    await contract.createEvent(EVENT_ID, EVENT_NAME, futureEventDate);
    await contract.setZoneCapacity(EVENT_ID, ZONE, ZONE_CAPACITY);
  });

  describe("Deployment", function () {
    it("sets organiser wallet correctly", async function () {
      expect(await contract.organiserWallet()).to.equal(organiser.address);
    });
    it("sets resale cap correctly", async function () {
      expect(await contract.resaleCapPercent()).to.equal(110);
    });
    it("grants deployer all roles", async function () {
      expect(await contract.isMinter(organiser.address)).to.be.true;
    });
  });

  describe("mintTicket()", function () {
    it("mints to buyer wallet", async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
      expect(await contract.ownerOf(TOKEN_ID)).to.equal(buyer1.address);
    });
    it("sets priceAtMint", async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
      expect(await contract.priceAtMint(TOKEN_ID)).to.equal(TICKET_PRICE);
    });
    it("initialises isUsed as false", async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
      expect(await contract.isUsed(TOKEN_ID)).to.be.false;
    });
    it("emits TicketMinted", async function () {
      await expect(contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE))
        .to.emit(contract, "TicketMinted").withArgs(TOKEN_ID, buyer1.address, EVENT_ID, ZONE, TICKET_PRICE);
    });
    it("reverts if zone sold out", async function () {
      for (let i = 0; i < ZONE_CAPACITY; i++)
        await contract.mintTicket(buyer1.address, i + 1, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
      await expect(contract.mintTicket(buyer1.address, 999, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE))
        .to.be.revertedWith("Zone is sold out");
    });
    it("reverts if event passed", async function () {
      await time.increaseTo(futureEventDate + 1);
      await expect(contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE))
        .to.be.revertedWith("Event has already passed");
    });
    it("reverts for non-minter", async function () {
      await expect(contract.connect(stranger).mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE))
        .to.be.reverted;
    });
  });

  describe("resellTicket()", function () {
    beforeEach(async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
    });
    it("transfers ownership", async function () {
      await contract.connect(buyer1).resellTicket(buyer1.address, buyer2.address, TOKEN_ID, { value: TICKET_PRICE });
      expect(await contract.ownerOf(TOKEN_ID)).to.equal(buyer2.address);
    });
    it("forwards royalty to organiser", async function () {
      const salePrice = ethers.parseEther("0.10");
      const expectedRoyalty = (salePrice * 5n) / 100n;
      const before = await ethers.provider.getBalance(organiser.address);
      await contract.connect(buyer1).resellTicket(buyer1.address, buyer2.address, TOKEN_ID, { value: salePrice });
      expect((await ethers.provider.getBalance(organiser.address)) - before).to.equal(expectedRoyalty);
    });
    it("reverts if price exceeds cap", async function () {
      await expect(contract.connect(buyer1).resellTicket(buyer1.address, buyer2.address, TOKEN_ID, { value: ethers.parseEther("0.12") }))
        .to.be.revertedWith("Exceeds resale cap");
    });
    it("reverts if ticket used", async function () {
      await contract.connect(gateStaff).markUsed(TOKEN_ID);
      await expect(contract.connect(buyer1).resellTicket(buyer1.address, buyer2.address, TOKEN_ID, { value: TICKET_PRICE }))
        .to.be.revertedWith("Ticket already used");
    });
  });

  describe("verifyTicket() and markUsed()", function () {
    beforeEach(async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
    });
    it("returns true for valid ticket", async function () {
      expect(await contract.verifyTicket(TOKEN_ID, buyer1.address)).to.be.true;
    });
    it("returns false for wrong owner", async function () {
      expect(await contract.verifyTicket(TOKEN_ID, buyer2.address)).to.be.false;
    });
    it("returns false after scan", async function () {
      await contract.connect(gateStaff).markUsed(TOKEN_ID);
      expect(await contract.verifyTicket(TOKEN_ID, buyer1.address)).to.be.false;
    });
    it("reverts if already scanned", async function () {
      await contract.connect(gateStaff).markUsed(TOKEN_ID);
      await expect(contract.connect(gateStaff).markUsed(TOKEN_ID)).to.be.revertedWith("Already scanned");
    });
    it("reverts without GATE_ROLE", async function () {
      await expect(contract.connect(stranger).markUsed(TOKEN_ID)).to.be.reverted;
    });
  });

  describe("revokeTicket()", function () {
    beforeEach(async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
    });
    it("burns the token", async function () {
      await contract.connect(admin).revokeTicket(TOKEN_ID, "Fraud");
      await expect(contract.ownerOf(TOKEN_ID)).to.be.reverted;
    });
    it("emits TicketRevoked", async function () {
      await expect(contract.connect(admin).revokeTicket(TOKEN_ID, "Fraud"))
        .to.emit(contract, "TicketRevoked").withArgs(TOKEN_ID, "Fraud");
    });
    it("reverts without ADMIN_ROLE", async function () {
      await expect(contract.connect(stranger).revokeTicket(TOKEN_ID, "X")).to.be.reverted;
    });
  });

  describe("getTicketInfo()", function () {
    it("returns correct info", async function () {
      await contract.mintTicket(buyer1.address, TOKEN_ID, IPFS_URI, EVENT_ID, ZONE, TICKET_PRICE);
      const info = await contract.getTicketInfo(TOKEN_ID);
      expect(info.owner).to.equal(buyer1.address);
      expect(info.used).to.be.false;
      expect(info.price).to.equal(TICKET_PRICE);
    });
  });
});
