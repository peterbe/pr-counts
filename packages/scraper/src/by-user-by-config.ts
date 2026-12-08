import { inArray } from "drizzle-orm";
import { byUsers } from "./by-user";
import { db } from "./db";
import { findFile } from "./find-file";
import { type ConfigData, getConfigFromRaw } from "./from-config-file";
import { users } from "./schema";
import { updateUser } from "./upsert";

const DEFAULT_SLEEP_SECONDS = 0;
const DEFAULT_DAYS_BACK = 1;

export async function byUsersByConfig({
	configfile,
	includeDrafts = false,
	daysBack = null,
	forceRefresh = false,
	sleepSeconds = null,
	date = "",
}: {
	configfile: string;
	includeDrafts?: boolean;
	daysBack?: number | string | null;
	forceRefresh?: boolean;
	sleepSeconds?: number | string | null;
	date?: string;
}) {
	const configfileFile = await findFile(configfile);
	if (!(await configfileFile.exists())) {
		throw new Error(`Config file ${configfile} does not exist`);
	}
	const raw = await configfileFile.json();
	const config = getConfigFromRaw(raw);
	const { org, repo, users } = config;

	sleepSeconds =
		sleepSeconds !== null
			? Number(sleepSeconds)
			: "sleep-seconds" in config
				? (config["sleep-seconds"] as number)
				: DEFAULT_SLEEP_SECONDS;
	daysBack =
		daysBack !== null
			? Number(daysBack)
			: "days-back" in config
				? (config["days-back"] as number)
				: DEFAULT_DAYS_BACK;

	await toggleDisabledUsers(users);
	await toggleTeamUsers(users);

	await byUsers({
		org,
		repo,
		users: users.filter((u) => !u.disabled),
		includeDrafts,
		daysBack,
		forceRefresh,
		sleepSeconds,
		date,
	});
}

async function toggleDisabledUsers(allUsers: ConfigData["users"]) {
	const map = new Map(allUsers.map((u) => [u.username, u.disabled]));
	const query = db
		.select()
		.from(users)
		.where(
			inArray(
				users.username,
				allUsers.map((u) => u.username),
			),
		);
	for (const row of await query) {
		if (row.disabled !== Boolean(map.get(row.username))) {
			await updateUser(row.id, {
				disabled: Boolean(map.get(row.username)),
				updated: new Date(),
			});
			console.log(
				"Toggled",
				row.username,
				"to disabled =",
				Boolean(map.get(row.username)),
			);
		}
	}
}

async function toggleTeamUsers(allUsers: ConfigData["users"]) {
	const map = new Map(allUsers.map((u) => [u.username, u.team]));
	const query = db
		.select()
		.from(users)
		.where(
			inArray(
				users.username,
				allUsers.map((u) => u.username),
			),
		);
	for (const row of await query) {
		if (row.team !== map.get(row.username)) {
			await updateUser(row.id, {
				team: map.get(row.username),
				updated: new Date(),
			});
			console.log("Toggled", row.username, "to team =", map.get(row.username));
		}
	}
}
