// Only ciphertext and opaque sync metadata cross the storage boundary.
const vault = (() => {
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  function encode(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 8192)
      s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  }
  function decode(s) {
    return Uint8Array.from(
      atob(s.replaceAll("-", "+").replaceAll("_", "/")),
      (x) => x.charCodeAt(0),
    );
  }
  let aes, mac, uid;
  async function unlock(id, secret) {
    if (!/^[\w-]{43}$/.test(secret) || encode(decode(secret)) !== secret)
      throw Error("Paste the complete 43-character vault key.");
    const root = await crypto.subtle.importKey(
      "raw",
      decode(secret),
      "HKDF",
      false,
      ["deriveKey"],
    );
    const derive = (purpose, algorithm, usage) =>
      crypto.subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: enc.encode(id),
          info: enc.encode("FitLog/v1/" + purpose),
        },
        root,
        algorithm,
        false,
        usage,
      );
    aes = await derive("record", { name: "AES-GCM", length: 256 }, [
      "encrypt",
      "decrypt",
    ]);
    mac = await derive("index", { name: "HMAC", hash: "SHA-256" }, ["sign"]);
    uid = id;
  }
  const opaque = async (id) =>
    encode(
      new Uint8Array(await crypto.subtle.sign("HMAC", mac, enc.encode(id))),
    );
  function params(iv, context) {
    return {
      name: "AES-GCM",
      iv,
      additionalData: enc.encode(
        JSON.stringify(["FitLog", 1, uid, ...context]),
      ),
    };
  }
  async function seal(data, context) {
    const iv = random(12);
    const cipher = await crypto.subtle.encrypt(
      params(iv, context),
      aes,
      enc.encode(JSON.stringify(data)),
    );
    return encode(iv) + "." + encode(new Uint8Array(cipher));
  }
  async function open(box, context) {
    try {
      const [iv, cipher] = box.split(".");
      return JSON.parse(
        dec.decode(
          await crypto.subtle.decrypt(
            params(decode(iv), context),
            aes,
            decode(cipher),
          ),
        ),
      );
    } catch {
      throw Error(
        "Could not unlock this vault. Check the vault key and account.",
      );
    }
  }
  async function pack(r) {
    const id = await opaque(r.id),
      stamp = r.stamp;
    const box = await seal(
      { id: r.id, deleted: !!r.deleted, payload: r.payload },
      [id, stamp],
    );
    return { id, stamp, box, dirty: !!r.dirty };
  }
  async function unpack(r) {
    const data = await open(r.box, [r.id, r.stamp]);
    if ((await opaque(data.id)) !== r.id) throw Error("Vault record mismatch.");
    return { ...data, stamp: r.stamp, dirty: !!r.dirty };
  }
  return {
    unlock,
    generate: () => encode(random(32)),
    pack,
    unpack,
    proof: () => seal("FitLog", ["proof"]),
    verify: async (proof) => {
      if ((await open(proof, ["proof"])) !== "FitLog")
        throw Error("Invalid vault.");
    },
  };
})();
