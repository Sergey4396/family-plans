import { randomUUID } from "node:crypto";
import { Router } from "express";
import { currentUser, requireAuth } from "../auth";
import { pool } from "../db";
import {
  isUuid,
  mapPlanRow,
  requireMembership,
  validatePlanInput,
  type PlanRow,
} from "../helpers";
import { handle, HttpError } from "../http";

const router = Router();
router.use(requireAuth);

const PLAN_SELECT_COLUMNS =
  "p.id, p.family_id, p.user_id, p.title, p.location, p.starts_at, p.ends_at, p.needs_ride, p.needs_car, p.note, p.created_at, p.updated_at";

router.get(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);

    const fromRaw = req.query.from;
    const toRaw = req.query.to;
    const from = typeof fromRaw === "string" ? new Date(fromRaw) : new Date(NaN);
    const to = typeof toRaw === "string" ? new Date(toRaw) : new Date(NaN);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new HttpError(400, "invalid_range", "Некорректный период для загрузки планов");
    }

    const withCounts = req.query.withCounts !== "false";
    const countExpr = withCounts
      ? "(select count(*)::int from plan_messages pm where pm.plan_id = p.id)"
      : "0::int";

    const result = await pool.query<PlanRow>(
      `select ${PLAN_SELECT_COLUMNS}, ${countExpr} as message_count
       from plans p
       join members me on me.family_id = p.family_id and me.user_id = $1
       join members author on author.family_id = p.family_id and author.user_id = p.user_id
       where p.family_id = $2
         and p.starts_at >= $3
         and p.starts_at < $4
       order by p.starts_at asc, p.ends_at asc, p.created_at asc`,
      [user.id, membership.familyId, from, to],
    );

    res.json(result.rows.map(mapPlanRow));
  }),
);

router.post(
  "/",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const input = validatePlanInput(req.body);
    const id = randomUUID();

    await pool.query(
      `insert into plans
         (id, family_id, user_id, title, location, starts_at, ends_at, needs_ride, needs_car, note)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        membership.familyId,
        user.id,
        input.title,
        input.location,
        input.startsAt,
        input.endsAt,
        req.body?.needsRide === true,
        req.body?.needsCar === true,
        input.note,
      ],
    );

    res.status(201).json({ id });
  }),
);

router.patch(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const planId = String(req.params.id ?? "");
    if (!isUuid(planId)) {
      throw new HttpError(404, "plan_not_found", "План не найден — возможно, его уже удалили");
    }
    const input = validatePlanInput(req.body);

    const updated = await pool.query(
      `update plans
       set title = $3,
           location = $4,
           starts_at = $5,
           ends_at = $6,
           needs_ride = $7,
           needs_car = $8,
           note = $9,
           updated_at = now()
       where id = $1 and user_id = $2 and family_id = $10
       returning id`,
      [
        planId,
        user.id,
        input.title,
        input.location,
        input.startsAt,
        input.endsAt,
        req.body?.needsRide === true,
        req.body?.needsCar === true,
        input.note,
        membership.familyId,
      ],
    );
    if ((updated.rowCount ?? 0) === 0) {
      throw new HttpError(404, "plan_not_found", "План не найден — возможно, его уже удалили");
    }
    res.json({ id: planId });
  }),
);

router.delete(
  "/:id",
  handle(async (req, res) => {
    const user = currentUser(req);
    const membership = await requireMembership(user.id);
    const planId = String(req.params.id ?? "");
    if (!isUuid(planId)) {
      throw new HttpError(404, "plan_not_found", "План уже удалён");
    }

    const deleted = await pool.query(
      "delete from plans where id = $1 and user_id = $2 and family_id = $3 returning id",
      [planId, user.id, membership.familyId],
    );
    if ((deleted.rowCount ?? 0) === 0) {
      throw new HttpError(404, "plan_not_found", "План уже удалён");
    }
    res.status(204).end();
  }),
);

export default router;
