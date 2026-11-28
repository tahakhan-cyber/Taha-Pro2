
const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");

module.exports = {
  config: {
    name: "leave",
    version: "1.0",
    author: "TAHA KHAN",
    category: "events"
  },

  onStart: async ({ threadsData, message, event, api, usersData }) => {
    if (event.logMessageType !== "log:unsubscribe") return;

    const { threadID } = event;
    const data = await threadsData.get(threadID);

    // Leave event setting
    if (data.settings.sendLeaveMessage === false) return;

    const leftID =
      event.logMessageData?.leftParticipantFbId ||
      event.logMessageData?.removedParticipantFbId;

    if (!leftID) return;

    // Don't create a card if the bot itself leaves
    if (String(leftID) === String(api.getCurrentUserID())) return;

    const memberName = await usersData.getName(leftID).catch(() => "Member");
    const groupName = data.threadName || "Our Group";

    let removerName = "Left the group";

    if (event.author && String(event.author) !== String(leftID)) {
      removerName = await usersData.getName(event.author).catch(() => "Admin");
    }

    let imagePath;

    try {
      imagePath = await createLeaveCard({
        memberName,
        groupName,
        removerName,
        memberID: leftID,
        threadID,
        api
      });
    } catch (error) {
      console.error("[LEAVE] Card error:", error);
    }

    let leaveMessage =
      `𝗚𝗢𝗢𝗗𝗕𝗬𝗘 ${memberName} 👋\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `A member has left the group.\n` +
      `We hope to see you again! 💜`;

    const form = {
      body: leaveMessage,
      mentions: [{ tag: memberName, id: leftID }]
    };

    if (imagePath && fs.existsSync(imagePath)) {
      form.attachment = fs.createReadStream(imagePath);
    }

    await message.send(form);

    if (imagePath && fs.existsSync(imagePath)) {
      setTimeout(() => {
        try {
          fs.unlinkSync(imagePath);
        } catch (_) {}
      }, 10000);
    }
  }
};

// Download image
async function downloadImage(url) {
  try {
    const response = await axios({
      method: "GET",
      url,
      responseType: "arraybuffer",
      timeout: 10000
    });
    return Buffer.from(response.data);
  } catch (_) {
    return null;
  }
}

// Get profile picture
async function getProfileImage(userID, api) {
  try {
    const info = await api.getUserInfo([userID]);
    const imageURL = info?.[userID]?.thumbSrc;

    if (imageURL) {
      const buffer = await downloadImage(imageURL);
      if (buffer) return await loadImage(buffer);
    }
  } catch (_) {}

  return null;
}

// Get group picture
async function getGroupImage(threadID, api) {
  try {
    const info = await api.getThreadInfo(threadID);

    if (info?.imageSrc) {
      const buffer = await downloadImage(info.imageSrc);
      if (buffer) return await loadImage(buffer);
    }
  } catch (_) {}

  return null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = "#a83dff";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "rgba(18, 10, 35, 0.94)";
  roundRect(ctx, x, y, w, h, 25);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#bd75ff";
  ctx.stroke();
  ctx.restore();
}

function fitText(ctx, text, maxWidth, maxSize = 34) {
  let size = maxSize;
  let value = String(text || "");

  ctx.font = `bold ${size}px Arial`;

  while (ctx.measureText(value).width > maxWidth && size > 16) {
    size--;
    ctx.font = `bold ${size}px Arial`;
  }

  while (ctx.measureText(value).width > maxWidth && value.length > 1) {
    value = value.slice(0, -1);
  }

  if (value !== String(text || "")) value += "…";

  return { value, size };
}

function drawAvatar(ctx, image, cx, cy, radius) {
  ctx.save();

  ctx.shadowColor = "#d05cff";
  ctx.shadowBlur = 25;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.strokeStyle = "#d28aff";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  if (image) {
    const side = Math.min(image.width, image.height);
    const sx = (image.width - side) / 2;
    const sy = (image.height - side) / 2;

    ctx.drawImage(
      image,
      sx, sy, side, side,
      cx - radius, cy - radius,
      radius * 2, radius * 2
    );
  } else {
    ctx.fillStyle = "#291544";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = "65px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("👤", cx, cy);
  }

  ctx.restore();
}

async function createLeaveCard({
  memberName,
  groupName,
  removerName,
  memberID,
  threadID,
  api
}) {
  const W = 1200;
  const H = 630;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const [memberImage, groupImage] = await Promise.all([
    getProfileImage(memberID, api),
    getGroupImage(threadID, api)
  ]);

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#080510");
  bg.addColorStop(0.5, "#180927");
  bg.addColorStop(1, "#05030c");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Glow
  const glow = ctx.createRadialGradient(300, 300, 10, 300, 300, 500);
  glow.addColorStop(0, "rgba(180, 40, 255, 0.28)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");

  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Stars
  for (let i = 0; i < 150; i++) {
    const x = (i * 197) % W;
    const y = (i * 83) % H;

    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.beginPath();
    ctx.arc(x, y, i % 5 === 0 ? 2 : 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer border
  ctx.save();
  ctx.shadowColor = "#b43cff";
  ctx.shadowBlur = 25;
  ctx.strokeStyle = "#bd75ff";
  ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, W - 20, H - 20, 26);
  ctx.stroke();
  ctx.restore();

  // Left panel
  panel(ctx, 34, 34, 405, 562);

  ctx.textAlign = "center";
  ctx.fillStyle = "#dcaaff";
  ctx.font = "bold 22px Arial";
  ctx.fillText("✦  MEMBER LEFT  ✦", 236, 82);

  ctx.font = "42px Arial";
  ctx.fillStyle = "#ffd66b";
  ctx.fillText("♛", 236, 137);

  drawAvatar(ctx, memberImage, 236, 285, 125);

  const memberFit = fitText(ctx, memberName, 350, 35);
  ctx.font = `bold ${memberFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(memberFit.value, 236, 455);

  // Left badge
  const badge = "✦  GOODBYE  ✦";
  ctx.font = "bold 21px Arial";

  const badgeGradient = ctx.createLinearGradient(70, 0, 400, 0);
  badgeGradient.addColorStop(0, "#54208b");
  badgeGradient.addColorStop(0.5, "#a84cff");
  badgeGradient.addColorStop(1, "#54208b");

  ctx.fillStyle = badgeGradient;
  roundRect(ctx, 95, 492, 282, 48, 15);
  ctx.fill();

  ctx.strokeStyle = "#e2b7ff";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.fillText(badge, 236, 523);

  // Right heading
  ctx.textAlign = "left";
  ctx.font = "bold 51px Arial";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#a93dff";
  ctx.shadowBlur = 18;
  ctx.fillText("GOODBYE", 490, 105);

  ctx.font = "bold 37px Arial";
  ctx.fillStyle = "#d9a5ff";
  ctx.fillText("MEMBER LEFT", 494, 151);
  ctx.shadowBlur = 0;

  // Underline
  const line = ctx.createLinearGradient(492, 0, 820, 0);
  line.addColorStop(0, "#7b2cff");
  line.addColorStop(1, "#dcaaff");

  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(494, 170);
  ctx.lineTo(760, 170);
  ctx.stroke();

  // Group panel
  panel(ctx, 486, 205, 674, 150);

  if (groupImage) {
    ctx.save();
    roundRect(ctx, 507, 225, 110, 110, 17);
    ctx.clip();
    ctx.drawImage(groupImage, 507, 225, 110, 110);
    ctx.restore();
  } else {
    ctx.fillStyle = "#291544";
    roundRect(ctx, 507, 225, 110, 110, 17);
    ctx.fill();

    ctx.font = "54px Arial";
    ctx.textAlign = "center";
    ctx.fillStyle = "#e2bdff";
    ctx.fillText("✿", 562, 296);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#bd7aff";
  ctx.font = "bold 19px Arial";
  ctx.fillText("GROUP", 646, 253);

  const groupFit = fitText(ctx, groupName, 480, 36);
  ctx.font = `bold ${groupFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(groupFit.value, 646, 302);

  // Left by panel
  panel(ctx, 486, 380, 674, 150);

  ctx.fillStyle = "#291544";
  ctx.beginPath();
  ctx.arc(567, 455, 53, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "48px Arial";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd36e";
  ctx.fillText("👋", 567, 472);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd36e";
  ctx.font = "bold 19px Arial";
  ctx.fillText("LEFT BY", 650, 432);

  const removerFit = fitText(ctx, removerName, 475, 34);
  ctx.font = `bold ${removerFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(removerFit.value, 650, 481);

  // Footer
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 27px Arial";
  ctx.shadowColor = "#a83dff";
  ctx.shadowBlur = 17;

  const brand = ctx.createLinearGradient(680, 0, 1050, 0);
  brand.addColorStop(0, "#ffffff");
  brand.addColorStop(0.5, "#d6a0ff");
  brand.addColorStop(1, "#8b42ff");

  ctx.fillStyle = brand;
  ctx.fillText("✦  POWERED BY TAHA KHAN  ✦", 823, 580);
  ctx.restore();

  ctx.textAlign = "right";
  ctx.font = "14px Arial";
  ctx.fillStyle = "rgba(230, 205, 255, 0.65)";
  ctx.fillText("You will be missed ✨", 1145, 610);

  const filePath = path.join(
    __dirname,
    `temp_leave_${Date.now()}.png`
  );

  await fs.writeFile(filePath, canvas.toBuffer("image/png"));

  return filePath;
}
