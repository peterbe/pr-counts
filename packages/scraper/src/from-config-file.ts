import * as v from "valibot";

const UserSchema = v.object({
	username: v.string(),
	startDate: v.optional(v.string()),
	disabled: v.optional(v.boolean()),
	team: v.optional(v.string()),
});

const ConfigSchema = v.object({
	org: v.string(),
	repo: v.string(),
	users: v.array(UserSchema),
	"sleep-seconds": v.optional(v.number()),
	"days-back": v.optional(v.number()),
});

export type ConfigData = v.InferOutput<typeof ConfigSchema>;

export function getConfigFromRaw(raw: object): ConfigData {
	const result = v.safeParse(ConfigSchema, raw);
	if (result.success) {
		const suppliedKeys = new Set(Object.keys(raw));
		const schemaKeys = new Set(Object.keys(result.output));
		const excessKeys = [...suppliedKeys].filter((x) => !schemaKeys.has(x));
		if (excessKeys.length > 0) {
			console.warn(
				`Warning: Excess keys in config file not recognized by schema: ${excessKeys.join(", ")}`,
			);
		}
		return result.output;
	} else {
		console.error(result.issues);
		throw new Error("Invalid config file");
	}
}
