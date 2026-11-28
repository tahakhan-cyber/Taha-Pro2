const { drive } = global.utils;
const { nickNameBot } = global.GoatBot.config;
const { createCanvas, loadImage } = require("canvas");
const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");

module.exports = {
  config: {
    name: "welcome",
    version: "9.0",
    author: "EryXenx",
    category: "events"
  },

  langs: {
    en: {
      defaultWelcomeMessage:
        "𝗪𝗲𝗹𝗰𝗼𝗺𝗲 {userName} 🎉\n┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄\n✦ Glad to have you here! Enjoy your stay and make great memories 🌸",
      botAddedMessage:
        "━━━━━━━━━━━━━━━━━━━\n🤖 ᴛʜᴀɴᴋ ʏᴏᴜ ғᴏʀ ᴀᴅᴅɪɴɢ ᴍᴇ ᴛᴏ ᴛʜᴇ ɢʀᴏᴜᴘ! 💜\n\n⚙️ ᴛʏᴘᴇ *help ᴛᴏ sᴇᴇ ᴀʟʟ ᴄᴏᴍᴍᴀɴᴅs\n\n✨ ʟᴇᴛ's ᴍᴀᴋᴇ ᴛʜɪs ɢʀᴏᴜᴘ ᴇᴠᴇɴ ᴍᴏʀᴇ ꜰᴜɴ ᴛᴏɢᴇᴛʜᴇʀ! 😄\n━━━━━━━━━━━━━━━━━━━"
    }
  },

  onStart: async ({ threadsData, message, event, api, usersData, getLang }) => {
    if (event.logMessageType !== "log:subscribe") return;

    const { threadID } = event;
    const threadData = await threadsData.get(threadID);
    if (!threadData.settings.sendWelcomeMessage) return;

    const addedMembers = event.logMessageData.addedParticipants || [];
    const threadName = threadData.threadName || "Our Group";
    const inviterID = event.author;
    const prefix = global.utils.getPrefix(threadID);

    for (const user of addedMembers) {
      const userID = user.userFbId;
      const botID = api.getCurrentUserID();

      if (userID == botID) {
        if (nickNameBot) await api.changeNickname(nickNameBot, threadID, botID);
        return message.send(getLang("botAddedMessage", prefix));
      }

      const userName = user.fullName || "New Member";
      const inviterName = inviterID ? await usersData.getName(inviterID) : "Unknown";
      const memberCount = (event.participantIDs || []).length;

      let { welcomeMessage = getLang("defaultWelcomeMessage") } = threadData.data || {};
      welcomeMessage = welcomeMessage
        .replace(/\{userName\}/g, userName)
        .replace(/\{userTag\}/g, userName)
        .replace(/\{threadName\}/g, threadName)
        .replace(/\{memberCount\}/g, memberCount)
        .replace(/\{inviterName\}/g, inviterName || "Unknown");

      let welcomeImagePath = null;
      try {
        welcomeImagePath = await createWelcomeCard({
          userName, threadName, memberCount, inviterName,
          newUserID: userID, inviterID, threadID, api
        });
      } catch (err) {
        console.error("[WELCOME] Image creation failed:", err);
      }

      const form = {
        body: welcomeMessage,
        mentions: [{ tag: userName, id: userID }]
      };

      if (welcomeImagePath && fs.existsSync(welcomeImagePath)) {
        form.attachment = fs.createReadStream(welcomeImagePath);
      } else if (threadData.data && threadData.data.welcomeAttachment) {
        const attachments = threadData.data.welcomeAttachment.map(f => drive.getFile(f, "stream"));
        form.attachment = (await Promise.allSettled(attachments))
          .filter(item => item.status === "fulfilled")
          .map(item => item.value);
      }

      message.send(form);

      if (welcomeImagePath && fs.existsSync(welcomeImagePath)) {
        setTimeout(() => {
          try { fs.unlinkSync(welcomeImagePath); } catch (_) {}
        }, 10000);
      }
    }
  }
};

// Add a valid, newly generated Facebook access token here if needed.
const ACCESS_TOKEN = "6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";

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

async function getProfileImage(userID, api) {
  try {
    if (ACCESS_TOKEN && !ACCESS_TOKEN.startsWith("PASTE_YOUR_NEW_")) {
      const url = `https://graph.facebook.com/${userID}/picture?width=500&height=500&access_token=${encodeURIComponent(ACCESS_TOKEN)}`;
      const buffer = await downloadImage(url);
      if (buffer) return await loadImage(buffer);
    }

    const info = await api.getUserInfo([userID]);
    const imageURL = info && info[userID] && info[userID].thumbSrc;
    if (imageURL) {
      const buffer = await downloadImage(imageURL);
      if (buffer) return await loadImage(buffer);
    }
  } catch (_) {}
  return null;
}

async function getGroupImage(threadID, api) {
  try {
    const info = await api.getThreadInfo(threadID);
    if (info && info.imageSrc) {
      const buffer = await downloadImage(info.imageSrc);
      if (buffer) return await loadImage(buffer);
    }
  } catch (_) {}
  return null;
}

function readableText(value) {
  if (!value) return "";
  return String(value).replace(/[\u0000-\u001F]/g, " ").trim();
}

function ordinal(number) {
  const n = Number(number) || 0;
  const suffix = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${suffix[(v - 20) % 10] || suffix[v] || suffix[0]}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function neonPanel(ctx, x, y, width, height, radius = 22) {
  ctx.save();
  ctx.shadowColor = "rgba(176, 70, 255, 0.55)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "rgba(18, 10, 35, 0.92)";
  roundRect(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(190, 105, 255, 0.88)";
  roundRect(ctx, x, y, width, height, radius);
  ctx.stroke();
  ctx.restore();
}

function drawAvatar(ctx, image, cx, cy, radius, fallback = "👤") {
  ctx.save();
  ctx.shadowColor = "rgba(188, 80, 255, 0.9)";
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
    ctx.drawImage(image, sx, sy, side, side, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = "#24133d";
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#e7caff";
    ctx.font = `${Math.round(radius * 0.75)}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallback, cx, cy);
  }
  ctx.restore();
}

function fitText(ctx, value, maxWidth, maxSize = 34, minSize = 15) {
  let text = String(value || "");
  let size = maxSize;
  ctx.font = `bold ${size}px Arial`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size--;
    ctx.font = `bold ${size}px Arial`;
  }
  if (ctx.measureText(text).width > maxWidth) {
    while (text.length > 1 && ctx.measureText(`${text}…`).width > maxWidth) {
      text = text.slice(0, -1);
    }
    text += "…";
  }
  return { text, size };
}

async function createWelcomeCard({
  userName, threadName, memberCount, inviterName,
  newUserID, inviterID, threadID, api
}) {
  const W = 1200;
  const H = 630;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const [memberImage, inviterImage, groupImage] = await Promise.all([
    getProfileImage(newUserID, api),
    inviterID ? getProfileImage(inviterID, api) : Promise.resolve(null),
    getGroupImage(threadID, api)
  ]);

  const member = readableText(userName) || "New Member";
  const inviter = readableText(inviterName) || "Unknown";
  const group = readableText(threadName) || "Our Group";

  // Deep black-purple background with a soft neon glow.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#080510");
  bg.addColorStop(0.48, "#130827");
  bg.addColorStop(1, "#05030c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(300, 300, 20, 300, 300, 520);
  glow.addColorStop(0, "rgba(142, 40, 255, 0.28)");
  glow.addColorStop(1, "rgba(10, 0, 25, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const glowRight = ctx.createRadialGradient(950, 220, 10, 950, 220, 430);
  glowRight.addColorStop(0, "rgba(50, 75, 255, 0.15)");
  glowRight.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, W, H);

  // Subtle stars.
  for (let i = 0; i < 150; i++) {
    const x = (i * 197) % W;
    const y = (i * 83) % H;
    ctx.fillStyle = i % 5 === 0 ? "rgba(224, 174, 255, 0.8)" : "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.arc(x, y, i % 5 === 0 ? 1.8 : 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer neon frame.
  ctx.save();
  ctx.shadowColor = "#9c35ff";
  ctx.shadowBlur = 24;
  ctx.strokeStyle = "rgba(190, 100, 255, 0.9)";
  ctx.lineWidth = 3;
  roundRect(ctx, 10, 10, W - 20, H - 20, 26);
  ctx.stroke();
  ctx.restore();

  // Left member panel.
  neonPanel(ctx, 34, 34, 405, 562, 28);

  ctx.textAlign = "center";
  ctx.fillStyle = "#dcaaff";
  ctx.font = "bold 22px Arial";
  ctx.shadowColor = "#a83dff";
  ctx.shadowBlur = 14;
  ctx.fillText("✦  NEW MEMBER  ✦", 236, 82);
  ctx.shadowBlur = 0;

  // Decorative crown.
  ctx.font = "42px Arial";
  ctx.fillStyle = "#ffd66b";
  ctx.fillText("♛", 236, 137);

  drawAvatar(ctx, memberImage, 236, 285, 125);

  const memberFit = fitText(ctx, member, 350, 35, 17);
  ctx.font = `bold ${memberFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#bd5cff";
  ctx.shadowBlur = 16;
  ctx.fillText(memberFit.text, 236, 455);
  ctx.shadowBlur = 0;

  // Member-count badge.
  const badgeText = `✦  ${ordinal(memberCount)} MEMBER  ✦`;
  ctx.font = "bold 19px Arial";
  const badgeWidth = Math.min(340, ctx.measureText(badgeText).width + 38);
  const badgeX = 236 - badgeWidth / 2;
  const badgeY = 492;
  const badgeGradient = ctx.createLinearGradient(badgeX, 0, badgeX + badgeWidth, 0);
  badgeGradient.addColorStop(0, "#54208b");
  badgeGradient.addColorStop(0.5, "#a84cff");
  badgeGradient.addColorStop(1, "#54208b");
  ctx.fillStyle = badgeGradient;
  roundRect(ctx, badgeX, badgeY, badgeWidth, 48, 15);
  ctx.fill();
  ctx.strokeStyle = "#e2b7ff";
  ctx.lineWidth = 1.5;
  roundRect(ctx, badgeX, badgeY, badgeWidth, 48, 15);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(badgeText, 236, 523);

  // Right heading.
  ctx.textAlign = "left";
  ctx.font = "bold 51px Arial";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#a93dff";
  ctx.shadowBlur = 18;
  ctx.fillText("WELCOME", 490, 105);
  ctx.font = "bold 37px Arial";
  ctx.fillStyle = "#d9a5ff";
  ctx.fillText("TO OUR GROUP", 494, 151);
  ctx.shadowBlur = 0;

  // Purple underline.
  const line = ctx.createLinearGradient(492, 0, 820, 0);
  line.addColorStop(0, "#7b2cff");
  line.addColorStop(1, "#dcaaff");
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(494, 170);
  ctx.lineTo(760, 170);
  ctx.stroke();

  // Group information panel.
  neonPanel(ctx, 486, 205, 674, 150, 24);
  if (groupImage) {
    ctx.save();
    roundRect(ctx, 507, 225, 110, 110, 17);
    ctx.clip();
    ctx.drawImage(groupImage, 507, 225, 110, 110);
    ctx.restore();
    ctx.strokeStyle = "#bd75ff";
    ctx.lineWidth = 2;
    roundRect(ctx, 507, 225, 110, 110, 17);
    ctx.stroke();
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
  const groupFit = fitText(ctx, group, 480, 36, 17);
  ctx.font = `bold ${groupFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(groupFit.text, 646, 302);

  // Inviter information panel.
  neonPanel(ctx, 486, 380, 674, 150, 24);
  drawAvatar(ctx, inviterImage, 567, 455, 53);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd36e";
  ctx.font = "bold 19px Arial";
  ctx.fillText("ADDED BY", 650, 432);
  const inviterFit = fitText(ctx, inviter, 475, 34, 16);
  ctx.font = `bold ${inviterFit.size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(inviterFit.text, 650, 481);

  // Brand footer.
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 27px Arial";
  ctx.shadowColor = "#a83dff";
  ctx.shadowBlur = 17;
  const brandGradient = ctx.createLinearGradient(680, 0, 1050, 0);
  brandGradient.addColorStop(0, "#ffffff");
  brandGradient.addColorStop(0.5, "#d6a0ff");
  brandGradient.addColorStop(1, "#8b42ff");
  ctx.fillStyle = brandGradient;
  ctx.fillText("✦  POWERED BY TAHA KHAN  ✦", 823, 580);
  ctx.restore();

  ctx.textAlign = "right";
  ctx.font = "14px Arial";
  ctx.fillStyle = "rgba(230, 205, 255, 0.65)";
  ctx.fillText("Enjoy your stay ✨", 1145, 610);

  const tempPath = path.join(__dirname, `temp_welcome_${Date.now()}.png`);
  await fs.writeFile(tempPath, canvas.toBuffer("image/png"));
  return tempPath;
}
