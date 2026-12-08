import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { inArray } from "drizzle-orm";
import { db } from "./db";
import { findFile } from "./find-file";
import { getConfigFromRaw } from "./from-config-file";
import {
	prsTable as prs,
	type SelectPR,
	type SelectUser,
	users,
} from "./schema";

export async function exportJson({
	configfile,
	destination,
}: {
	configfile: string;
	destination: string;
}) {
	const configfileFile = await findFile(configfile);
	if (!(await configfileFile.exists())) {
		throw new Error(`Config file ${configfile} does not exist`);
	}
	const raw = await configfileFile.json();
	const config = getConfigFromRaw(raw);

	if (!destination) {
		destination = "./packages/scraper/public/exports";
	}
	if (!existsSync(destination)) {
		mkdirSync(destination, { recursive: true });
	} else if (!statSync(destination).isDirectory()) {
		throw new Error(`Destination ${destination} is not a directory`);
	}
	console.log(`Exporting JSON data to ${destination}`);

	const activeUserNames = config.users
		.filter((u) => !u.disabled)
		.map((u) => u.username);

	await exportPRCounts(activeUserNames, destination);
	await exportPRs(activeUserNames, destination);
	await exportUsers(activeUserNames, destination);
}

async function exportPRCounts(usernames: string[], destination: string) {
	type Select = Pick<
		SelectPR,
		| "org"
		| "repo"
		| "username"
		| "count_prs_created"
		| "count_prs_reviewed"
		| "date"
	>;

	const results: Select[] = await db
		.select({
			org: prs.org,
			repo: prs.repo,
			username: prs.username,
			count_prs_created: prs.count_prs_created,
			count_prs_reviewed: prs.count_prs_reviewed,
			date: prs.date,
		})
		.from(prs)
		.where(inArray(prs.username, usernames))
		.orderBy(prs.date, prs.username);

	type SubSelect = Pick<
		Select,
		"username" | "count_prs_created" | "count_prs_reviewed"
	>;
	const nwos: Record<string, SubSelect[]> = {};
	for (const result of results) {
		const { org, repo, ...rest } = result;
		const nwo = `${org}/${repo}`;
		if (!nwos[nwo]) {
			nwos[nwo] = [];
		}
		if (nwos[nwo]) {
			nwos[nwo].push(rest);
		}
	}
	const file = join(destination, `pr-counts.json`);
	await Bun.write(file, JSON.stringify(nwos, null, 2));
	console.log(`Exported ${results.length} records to ${file}`);
}

async function exportUsers(usernames: string[], destination: string) {
	type Select = Pick<SelectUser, "username" | "userdata" | "disabled" | "team">;
	const results: Select[] = await db
		.select({
			username: users.username,
			userdata: users.userdata,
			disabled: users.disabled,
			team: users.team,
		})
		.from(users)
		.where(inArray(users.username, usernames))
		.orderBy(users.username);

	type UserData = Record<string, string | number | boolean>;
	type UserExport = {
		userdata: UserData;
		disabled: boolean;
		team: string | null;
	};
	const userdatas: Record<string, UserExport> = {};
	for (const result of results) {
		const { username, userdata } = result;
		userdatas[username] = {
			userdata: userdata as unknown as UserData,
			disabled: result.disabled,
			team: result.team,
		};
	}
	const file = join(destination, "users.json");
	await Bun.write(file, JSON.stringify({ users: userdatas }, null, 2));
	console.log(`Exported ${results.length} records to ${file}`);
}

async function exportPRs(usernames: string[], destination: string) {
	type Select = Pick<
		SelectPR,
		| "org"
		| "repo"
		| "username"
		| "count_prs_created"
		| "count_prs_reviewed"
		| "created_prs"
		| "reviewed_prs"
		| "date"
	>;
	const results: Select[] = await db
		.select({
			org: prs.org,
			repo: prs.repo,
			username: prs.username,
			count_prs_created: prs.count_prs_created,
			count_prs_reviewed: prs.count_prs_reviewed,
			date: prs.date,
			created_prs: prs.created_prs,
			reviewed_prs: prs.reviewed_prs,
		})
		.from(prs)
		.where(inArray(prs.username, usernames))
		.orderBy(prs.date, prs.username)
		.limit(10_000);

	type SubSelect = Pick<
		Select,
		| "count_prs_created"
		| "count_prs_reviewed"
		| "created_prs"
		| "reviewed_prs"
		| "date"
	>;
	const users: Record<string, SubSelect[]> = {};
	for (const result of results) {
		const { username, ...rest } = result;
		if (!users[username]) {
			users[username] = [];
		}
		users[username].push(rest);
	}
	for (const [username, userRecords] of Object.entries(users)) {
		const file = join(destination, `prs-${username}.json`);
		await Bun.write(
			file,
			JSON.stringify({ count: userRecords.length, prs: userRecords }, null, 2),
		);
		console.log(`Exported ${userRecords.length} records to ${file}`);
	}
}
