import { randomUUID } from "node:crypto";
import { Router } from "express";
import { currentUser } from "../auth";
import { pool } from "../db";
import {
  getAccessiblePlan,
  isUuid,
  mapMessageRow,
  parseLimit,
  parseMessageBody,
  requireMembership,
  type MessageRow,
} from "../helpers";
import { handle, HttpError } from "../http";

/**
 * Чаты: сообщения конкретного плана и общий чат семьи.
 * Маршрутизатор монтируется в /api с requireAuth.
 */
const router = Router();

// ---------------------------------------------------------------------------
// Чат события
// ---------------------------------------------------------------------------

router.get(
  "/plans/:planId/messages",
  handle(async (req, res) => {
    const user = currentUser(req);
    const plan = await getAccessiblePlan(String(req.params.planId ?? ""), user.id);
    const limit = parseLimit(req.query.limit);

    const result = await pool.query<MessageRow>(
      `select id, user_id, body, created_at
       from (
         select id, user_id, body, created_at
         from plan_messages
         where plan_id = $1
         order by created_at desc, id desc
         limit $2
       ) recent
       order by created_at asc, id asc`,
      [plan.id, limit],
    );
    res.json(result.rows.map(mapMessageRow));
  }),
);

router.post(
  "/plans/:planId/messages",
  handle(async (req, res) => {
    const user = currentUser(req);
    const plan = await getAccessiblePlan(String(req.params.planId ?? ""), user.id);
    const body = parseMessageBody((req.body ?? {}).body);
    const id = randomUUID();

    const inserted = await pool.query<MessageRow>(
      `insert into plan_messages (id, plan_id, user_id, body)
       values ($1, $2, $3, $4)
       returning id, user_id, body, created_at`,
      [id, plan.id, user.id, body],
    );
    res.status(201).json(mapMessageRow(inserted.rows[0]));
  }),
);

router.delete(
  "/plan-messages/:messageId",
  handle(async (req, res) => {
    const user = currentUser(req);
    const messageId = String(req.params.messageId ?? "");
    if (!isUuid(messageId)) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }

    const found = await pool.query<{ id: string; user_id: string; plan_id: string }>(
      "select id, user_id, plan_id from plan_messages where id = $1",
      [messageId],
    );
    const message = found.rows[0];
    if (!message) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }

    // Если план недоступен (пользователь вне семьи или автор плана вышел), не раскрываем его.
    await getAccessiblePlan(message.plan_id, user.id);

    if (message.user_id !== user.id) {
      throw new HttpError(403, "forbidden", "Можно удалить только своё сообщение.");
    }

    const deleted = await pool.query(
      "delete from plan_messages where id = $1 and user_id = $2 returning id",
      [messageId, user.id],
    );
    if ((deleted.rowCount ?? 0) === 0) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }
    res.status(204).end();
  }),
);

// ---------------------------------------------------------------------------
// Общий чат семьи
// ---------------------------------------------------------------------------

router.get(
  "/chat/messages",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const limit = parseLimit(req.query.limit);

    const result = await pool.query<MessageRow>(
      `select id, user_id, body, created_at
       from (
         select id, user_id, body, created_at
         from general_messages
         where family_id = $1
         order by created_at desc, id desc
         limit $2
       ) recent
       order by created_at asc, id asc`,
      [membership.familyId, limit],
    );
    res.json(result.rows.map(mapMessageRow));
  }),
);

router.post(
  "/chat/messages",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const body = parseMessageBody((req.body ?? {}).body);
    const id = randomUUID();

    const inserted = await pool.query<MessageRow>(
      `insert into general_messages (id, family_id, user_id, body)
       values ($1, $2, $3, $4)
       returning id, user_id, body, created_at`,
      [id, membership.familyId, user.id, body],
    );
    res.status(201).json(mapMessageRow(inserted.rows[0]));
  }),
);

router.delete(
  "/chat/messages/:messageId",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const messageId = String(req.params.messageId ?? "");
    if (!isUuid(messageId)) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }

    const found = await pool.query<{ id: string; user_id: string; family_id: string }>(
      "select id, user_id, family_id from general_messages where id = $1",
      [messageId],
    );
    const message = found.rows[0];
    if (!message || message.family_id !== membership.familyId) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }
    if (message.user_id !== user.id) {
      throw new HttpError(403, "forbidden", "Можно удалить только своё сообщение.");
    }

    const deleted = await pool.query(
      "delete from general_messages where id = $1 and user_id = $2 returning id",
      [messageId, user.id],
    );
    if ((deleted.rowCount ?? 0) === 0) {
      throw new HttpError(404, "message_not_found", "Сообщение уже удалено");
    }
    res.status(204).end();
  }),
);

export default router;
