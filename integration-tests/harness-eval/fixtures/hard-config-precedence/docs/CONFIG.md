# Configuration

`loadConfig({ argv, env, cwd })` in `src/config.js` returns the app's settings.
`argv` is the command-line arguments (without `node` and the script), `env` an
object of environment variables, `cwd` the directory to look for the config
file in.

## Keys and types

`DEFAULTS` in `src/defaults.js` is the schema. A **key** is the dotted path of
a value in it that is not a plain object: `name`, `server.port`,
`cache.ttlSeconds`, `features`. The plain objects (`server`, `log`, `cache`)
are sections, not keys. Each key has the type of its default: string, number,
boolean, or array of strings.

The result has the same shape as `DEFAULTS`. `loadConfig` never modifies
`DEFAULTS`, and the result shares no object or array with it.

## Sources and precedence

From lowest to highest; a source only replaces the keys it sets:

1. the defaults;
2. the config file, `app.config.json` in `cwd`; it is optional;
3. environment variables;
4. command-line flags.

When the same key is set more than once in one source, the last one wins.

## The config file

A JSON object with the same nesting as `DEFAULTS`, holding any subset of the
keys: `{ "server": { "port": 8080 } }`. Values are not coerced: each must
already have the JSON type of its key (a number for `server.port`, an array of
strings for `features`, and so on).

## Environment variables

A key's variable is `APP_` followed by the segments of its path in upper snake
case, joined by a double underscore: `server.port` is `APP_SERVER__PORT`,
`cache.ttlSeconds` is `APP_CACHE__TTL_SECONDS`, `name` is `APP_NAME`.
Variables that do not start with `APP_` are not ours and are ignored. A
variable whose value is the empty string is ignored as if it were not set.

## Command-line flags

- `--server.port=8080` or `--server.port 8080` (the next argument is the
  value).
- For a boolean key, `--server.tls` alone means `true` and does not take the
  next argument; `--server.tls=false` works too, and `--no-server.tls` means
  `false`. `--no-<key>` on a key that is not boolean is an invalid value.
- A non-boolean flag with no `=` and no next argument is an invalid value.
- Arguments that do not start with `--` and are not a flag's value are
  ignored.

## Coercion

Values from the environment and from flags are strings, turned into the key's
type:

- number: an optional `-`, digits, and an optional `.` followed by digits
  (`8080`, `-1`, `0.5`); anything else is invalid.
- boolean: exactly `true`, `false`, `1` or `0`; `1` is `true`, `0` is `false`.
- array: split on commas, each item trimmed, empty items dropped
  (`"a, b,,c"` is `["a", "b", "c"]`).
- string: used as it is.

## Errors

Every error is a `ConfigError` with `key` and `source` properties, and its
message contains both, written exactly as in those properties. `source` is
`"file"`, `"env"` or `"argv"`. `key` is the dotted path for the file and for flags (`server.prot`, without `--` or
`no-`), and the variable's name for the environment (`APP_SERVER__PROT`).

- **Unknown key**: a key, variable or flag that matches no key in the
  schema, including a section name (`--server=1`). Thrown whichever source it
  comes from.
- **Invalid value**: a value of the wrong type in the file, or a string that
  cannot be coerced. The error also has a `value` property with the value as
  given (the raw string, or the JSON value from the file), and the message
  includes it.
