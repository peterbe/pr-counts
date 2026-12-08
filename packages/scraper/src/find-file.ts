import { resolve } from "node:path";
import type { BunFile } from "bun";

export async function findFile(filename: string): Promise<BunFile> {
	let file = Bun.file(filename);
	if (await file.exists()) {
		console.log(`Loading config from ${resolve(filename)}`);
		return file;
	}

	if (filename.startsWith("/")) {
		throw new Error(`Config file ${filename} not found`);
	}
	const relFilename = resolve(process.cwd(), "..", "..", filename);
	file = Bun.file(relFilename);
	if (await file.exists()) {
		console.log(`Loading config from ${relFilename}`);
		return file;
	}

	throw new Error(`Config file ${filename} not found`);
}
