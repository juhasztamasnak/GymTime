import {createECDH,randomBytes} from "node:crypto";
const ecdh=createECDH("prime256v1");
ecdh.generateKeys();
const privateKey=Buffer.concat([Buffer.alloc(32-ecdh.getPrivateKey().length),ecdh.getPrivateKey()]);
console.log(`GYM_VAPID_PUBLIC=${ecdh.getPublicKey().toString("base64url")}`);
console.log(`GYM_VAPID_PRIVATE=${privateKey.toString("base64url")}`);
console.log(`GYM_CRON_SECRET=${randomBytes(32).toString("base64url")}`);
console.log("Keep the private key and cron secret private. Never commit them.");
