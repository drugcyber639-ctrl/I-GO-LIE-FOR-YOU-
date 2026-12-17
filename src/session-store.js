import session from "express-session";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export class PrismaSessionStore extends session.Store {
  async get(sid, callback) {
    try {
      const row = await prisma.session.findUnique({ where: { sid } });
      if (!row || row.expiresAt <= new Date()) {
        if (row) await prisma.session.delete({ where: { sid } }).catch(() => {});
        return callback(null, null);
      }
      callback(null, row.data);
    } catch (error) { callback(error); }
  }

  async set(sid, data, callback = () => {}) {
    try {
      const expiresAt = data.cookie?.expires ? new Date(data.cookie.expires) : new Date(Date.now() + 86400000);
      await prisma.session.upsert({
        where: { sid },
        create: { sid, data, userId: data.userId || null, expiresAt },
        update: { data, userId: data.userId || null, expiresAt }
      });
      callback(null);
    } catch (error) { callback(error); }
  }

  async touch(sid, data, callback = () => {}) {
    try {
      const expiresAt = data.cookie?.expires ? new Date(data.cookie.expires) : new Date(Date.now() + 86400000);
      await prisma.session.updateMany({ where: { sid }, data: { expiresAt, userId: data.userId || null } });
      callback(null);
    } catch (error) { callback(error); }
  }

  async destroy(sid, callback = () => {}) {
    try {
      await prisma.session.deleteMany({ where: { sid } });
      callback(null);
    } catch (error) { callback(error); }
  }
}
