import { randomUUID } from "node:crypto";
import { Router } from "express";
import { currentUser, requireAuth } from "../auth";
import { pool, withTransaction } from "../db";
import {
  generateUniqueInviteCode,
  getFamilyForUser,
  isUuid,
  listMembers,
  normalizeInviteCode,
  parseFamilyName,
  requireMembership,
} from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth);

// Текущая семья пользователя или null, если он ещё не создал семью и не вступил.
router.get(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    res.json(await getFamilyForUser(user.id));
  }),
);

router.get(
  "/members",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    res.json(await listMembers(membership.familyId));
  }),
);

router.post(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const name = parseFamilyName(payload.name);

    const existing = await pool.query("select 1 from members where user_id = $1", [user.id]);
    if ((existing.rowCount ?? 0) > 0) {
      throw new HttpError(409, "already_in_family", "Вы уже состоите в семье");
    }

    const familyId = await withTransaction(async (client) => {
      const id = randomUUID();
      const code = await generateUniqueInviteCode(client);
      await client.query(
        "insert into families (id, name, owner_id, invite_code) values ($1, $2, $3, $4)",
        [id, name, user.id, code],
      );
      await client.query(
        "insert into members (family_id, user_id, role) values ($1, $2, 'owner')",
        [id, user.id],
      );
      return id;
    });

    res.status(201).json({ familyId });
  }),
);

router.post(
  "/join",
  handle(async (req, res) => {
    const user = currentUser(req);
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const code = normalizeInviteCode(payload.code);
    if (!code) {
      throw new HttpError(400, "invalid_code", "Введите код приглашения");
    }

    const familyResult = await pool.query<{ id: string }>(
      "select id from families where invite_code = $1",
      [code],
    );
    const family = familyResult.rows[0];
    if (!family) {
      throw new HttpError(
        404,
        "invite_not_found",
        "Код приглашения не найден в «Семейных планах»",
      );
    }

    const existing = await pool.query<{ family_id: string }>(
      "select family_id from members where user_id = $1",
      [user.id],
    );
    const current = existing.rows[0];
    if (current) {
      if (current.family_id === family.id) {
        res.json({ familyId: family.id });
        return;
      }
      throw new HttpError(
        409,
        "already_in_family",
        "Вы уже состоите в другой семье «Семейных планов»",
      );
    }

    await pool.query(
      "insert into members (family_id, user_id, role) values ($1, $2, 'member')",
      [family.id, user.id],
    );
    res.json({ familyId: family.id });
  }),
);

router.patch(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    if (membership.role !== "owner") {
      throw new HttpError(
        403,
        "forbidden",
        "Переименовать семью может только организатор",
      );
    }
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const name = parseFamilyName(payload.name);
    await pool.query("update families set name = $2 where id = $1", [
      membership.familyId,
      name,
    ]);
    res.json({ ok: true });
  }),
);

router.post(
  "/regenerate-code",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    if (membership.role !== "owner") {
      throw new HttpError(
        403,
        "forbidden",
        "Менять код приглашения может только создатель семьи",
      );
    }
    const inviteCode = await generateUniqueInviteCode();
    await pool.query("update families set invite_code = $2 where id = $1", [
      membership.familyId,
      inviteCode,
    ]);
    res.json({ inviteCode });
  }),
);

router.delete(
  "/members/:userId",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const targetUserId = String(req.params.userId ?? "");

    if (membership.role !== "owner") {
      throw new HttpError(
        403,
        "forbidden",
        "Исключать участников может только создатель семьи",
      );
    }
    if (!isUuid(targetUserId)) {
      throw new HttpError(404, "member_not_found", "Участник не найден");
    }
    if (targetUserId === user.id) {
      throw new HttpError(400, "cannot_remove_self", "Нельзя исключить самого себя");
    }

    const removed = await pool.query(
      "delete from members where family_id = $1 and user_id = $2 returning user_id",
      [membership.familyId, targetUserId],
    );
    if ((removed.rowCount ?? 0) === 0) {
      throw new HttpError(404, "member_not_found", "Участник не найден");
    }
    res.status(204).end();
  }),
);

router.post(
  "/leave",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);

    await withTransaction(async (client) => {
      await client.query("delete from members where family_id = $1 and user_id = $2", [
        membership.familyId,
        user.id,
      ]);

      if (membership.role !== "owner") {
        return;
      }

      const next = await client.query<{ user_id: string }>(
        `select user_id from members
         where family_id = $1
         order by joined_at asc, user_id asc
         limit 1`,
        [membership.familyId],
      );
      const nextUserId = next.rows[0]?.user_id;
      if (!nextUserId) {
        await client.query("delete from families where id = $1", [membership.familyId]);
        return;
      }
      await client.query(
        "update members set role = 'owner' where family_id = $1 and user_id = $2",
        [membership.familyId, nextUserId],
      );
      await client.query("update families set owner_id = $2 where id = $1", [
        membership.familyId,
        nextUserId,
      ]);
    });

    res.status(204).end();
  }),
);

export default router;
