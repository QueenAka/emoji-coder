import emojiData from "https://cdn.jsdelivr.net/npm/emojibase-data@latest/en/data.json" with { type: "json" };

const emojiGrid = document.getElementById("emojiGrid");
const emojiSearch = document.getElementById("emojiSearch");
const emojiCategory = document.getElementById("emojiCategory");
const preview = document.getElementById("preview");
const encodeBtn = document.getElementById("encodeBtn");
const decodeBtn = document.getElementById("decodeBtn");
let randomEmojis = ["🏳️‍⚧️", "🇳🇴", "🍂", "💫", "🦔", "🤖"]; // Dis me fr
let selectedEmoji =
  randomEmojis[Math.floor(Math.random() * randomEmojis.length)];
preview.textContent = selectedEmoji;

const emojis = emojiData.map((item) => ({
  emoji: item.emoji,
  label: item.label || item.annotation || "",
  tags: item.tags || [],
  category: item.group,
}));

const categoryNames = [
  "Smiles & Emotion",
  "People & Body",
  "Component",
  "Animals & Nature",
  "Food & Drink",
  "Travel & Places",
  "Activities",
  "Objects",
  "Symbols",
  "Flags",
];

const categories = [...new Set(emojis.map((e) => e.category))];
categories.forEach((category) => {
  const option = document.createElement("option");
  option.value = category;
  option.textContent = categoryNames[category] || `Category ${category}`;
  emojiCategory.appendChild(option);
});

function renderEmojis() {
  const search = emojiSearch.value.toLowerCase().trim();
  const category = emojiCategory.value;
  emojiGrid.innerHTML = "";

  const filtered = emojis.filter((item) => {
    const matchesSearch =
      !search ||
      item.label.toLowerCase().includes(search) ||
      item.tags.some((tag) => tag.toLowerCase().includes(search)) ||
      item.emoji.includes(search);

    const matchesCategory =
      category === "" || String(item.category) === category;

    return matchesSearch && matchesCategory;
  });

  if (filtered.length === 0) {
    emojiGrid.textContent = "Nothing";
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "emoji-option";
    button.textContent = item.emoji;
    button.title = item.label;
    if (item.emoji === selectedEmoji) button.classList.add("selected");
    button.addEventListener("click", () => {
      selectedEmoji = item.emoji;
      preview.textContent = selectedEmoji;
      renderEmojis();
    });

    fragment.appendChild(button);
  });

  emojiGrid.appendChild(fragment);
}

emojiSearch.addEventListener("input", renderEmojis);
emojiCategory.addEventListener("change", renderEmojis);
renderEmojis();

function byteToSelector(byte) {
  if (byte < 16) return String.fromCodePoint(0xfe00 + byte);
  return String.fromCodePoint(0xe0100 + byte - 16);
}

function selectorToByte(cp) {
  if (cp >= 0xfe00 && cp <= 0xfe0f) return cp - 0xfe00;
  if (cp >= 0xe0100 && cp <= 0xe01ef) return cp - 0xe0100 + 16;
  return -1;
}

function setStatus(message) {
  const status = document.getElementById("status");
  status.textContent = message;
  status.classList.remove("hidden");
}

function setProgress(value) {
  document.getElementById("progress").classList.remove("hidden");
  document.getElementById("progressBar").style.width = `${value}%`;
}

function hideProgress() {
  document.getElementById("progress").classList.add("hidden");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = filename;
  document.body.appendChild(a);

  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function sha256(data) {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(hash);
}

async function encodeFile() {
  encodeBtn.disabled = true;
  hideProgress();

  try {
    const file = document.getElementById("file").files[0];
    if (!file) throw new Error("Select a file first.");

    setStatus("Reading file...");

    const fileBytes = new Uint8Array(await file.arrayBuffer());
    const encoder = new TextEncoder();
    const nameBytes = encoder.encode(file.name);
    const mimeBytes = encoder.encode(file.type || "application/octet-stream");

    if (nameBytes.length > 65535 || mimeBytes.length > 65535)
      throw new Error("Metadata is too large");

    if (fileBytes.length > 0xffffffff)
      throw new Error("File exceeds the supported 4GB limit");

    // File format shit
    // 4 bytes: EMJ2
    // 2 bytes: filename length
    // 2 bytes: MIME length
    // 4 bytes: data length
    // 32 bytes: SHA-256
    // N bytes: filename
    // N bytes: MIME
    // N bytes: original file
    // Total: 44 + filename length + MIME length + data length
    // Please dont break my format LMAO

    const hash = await sha256(fileBytes);
    const headerSize = 44;
    const totalSize =
      headerSize + nameBytes.length + mimeBytes.length + fileBytes.length;
    const buffer = new Uint8Array(totalSize);
    const view = new DataView(buffer.buffer);

    buffer.set(encoder.encode("EMJ2"), 0);
    view.setUint16(4, nameBytes.length);
    view.setUint16(6, mimeBytes.length);
    view.setUint32(8, fileBytes.length);

    buffer.set(hash, 12);
    let offset = headerSize;
    buffer.set(nameBytes, offset);
    offset += nameBytes.length;
    buffer.set(mimeBytes, offset);
    offset += mimeBytes.length;
    buffer.set(fileBytes, offset);

    setStatus("Encoding...");

    const chunks = [];
    let chunk = selectedEmoji;
    for (let i = 0; i < buffer.length; i++) {
      chunk += byteToSelector(buffer[i]);
      if ((i + 1) % 8192 === 0) {
        chunks.push(chunk);
        chunk = "";

        setProgress(((i + 1) / buffer.length) * 100);

        if (i % 65536 === 0)
          await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    if (chunk.length) chunks.push(chunk);
    const blob = new Blob(chunks, {
      type: "text/plain;charset=utf-8",
    });

    downloadBlob(blob, file.name + ".emoji.txt");
    setStatus(
      `Successfully encoded\n\n` +
        `Filename: ${file.name}\n` +
        `Original size: ${file.size.toLocaleString()} bytes\n` +
        `Encoded size: ${(blob.size / 1024 / 1024).toFixed(2)} MB\n` +
        `Emoji: ${selectedEmoji}\n` +
        `SHA-256: ${Array.from(hash)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")}`,
    );
  } catch (error) {
    setStatus("Error: " + error.message);
  } finally {
    encodeBtn.disabled = false;
    hideProgress();
  }
}

async function decodeFile() {
  decodeBtn.disabled = true;
  hideProgress();
  try {
    const file = document.getElementById("encodedFile").files[0];
    if (!file) throw new Error("Select an encoded text file.");

    setStatus("Reading encoded file...");

    const text = await file.text();
    const emojiCP = text.codePointAt(0);
    if (emojiCP === undefined) throw new Error("File is empty.");

    const emojiLength = emojiCP > 0xffff ? 2 : 1;
    const recovered = [];
    let offset = emojiLength;

    while (offset < text.length) {
      const cp = text.codePointAt(offset);
      const byte = selectorToByte(cp);
      if (byte === -1)
        throw new Error("Invalid character. File may be corrupted.");

      recovered.push(byte);
      offset += cp > 0xffff ? 2 : 1;
    }

    const buffer = new Uint8Array(recovered);
    if (buffer.length < 44) throw new Error("Encoded data is too short.");

    const view = new DataView(buffer.buffer);
    const magic = new TextDecoder().decode(buffer.subarray(0, 4));
    if (magic !== "EMJ2")
      throw new Error("Unsupported or invalid file format.");

    const nameLength = view.getUint16(4);
    const mimeLength = view.getUint16(6);
    const dataLength = view.getUint32(8);
    const expectedSize = 44 + nameLength + mimeLength + dataLength;

    if (expectedSize !== buffer.length) throw new Error("Data size mismatch.");

    const storedHash = buffer.slice(12, 44);
    let position = 44;
    const decoder = new TextDecoder("utf-8", {
      fatal: true,
    });

    const filename = decoder.decode(
      buffer.subarray(position, position + nameLength),
    );

    position += nameLength;
    const mimeType = decoder.decode(
      buffer.subarray(position, position + mimeLength),
    );

    position += mimeLength;

    if (
      !filename ||
      filename.includes("/") ||
      filename.includes("\\") ||
      filename === "." ||
      filename === ".."
    )
      throw new Error("Invalid filename.");

    const originalData = buffer.slice(position, position + dataLength);
    setStatus("Verifying SHA-256...");

    const actualHash = await sha256(originalData);
    const valid = storedHash.every((byte, i) => byte === actualHash[i]);
    if (!valid) throw new Error("Integrity verification failed.");
    const blob = new Blob([originalData], { type: mimeType });

    downloadBlob(blob, filename);
    setStatus(
      `Successfully decoded\n\n` +
        `Filename: ${filename}\n` +
        `Size: ${dataLength.toLocaleString()} bytes\n` +
        `Emoji: ${String.fromCodePoint(emojiCP)}\n` +
        `SHA-256: ${Array.from(actualHash)
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")}`,
    );
  } catch (error) {
    setStatus("Error: " + error.message);
  } finally {
    decodeBtn.disabled = false;
    hideProgress();
  }
}

encodeBtn.addEventListener("click", encodeFile);
decodeBtn.addEventListener("click", decodeFile);
