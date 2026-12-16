# hookinstall-cli

Copies versioned git hooks from a tracked directory into `.git/hooks` and marks them executable. Keep the scripts in `hooks/`, run one command, and every clone installs the same hooks.

## Quick start

```
node --experimental-strip-types src/cli.ts hooks/ --dry-run
```

Sample output, one line per hook:

```
install	pre-commit	4f2c9a1b77de
install	pre-push	91ba0c5e2d10
skip	commit-msg	0d7e33aa9182
```

Drop `--dry-run` to write the scripts and set their mode.

```
node --experimental-strip-types src/cli.ts hooks/
```

If you want a local copy to experiment with:

```
git clone https://github.com/arako-aleksandr/hookinstall-cli
cd hookinstall-cli
node --experimental-strip-types src/cli.ts hooks/ --target /tmp/hooks-demo
```

## How it works

1. List every regular file in the hooks directory, skipping dotfiles and empty files.
2. Reject names that do not match `^[a-z][a-z0-9-]*$`.
3. Hash the content with SHA-256 and keep the first 12 characters.
4. Compare with the file already present in the target directory.
5. Write new or changed scripts, `chmod 0755`, and leave identical ones alone.

## Options

| Flag | Default | Meaning |
| --- | --- | --- |
| `--target` | `.git/hooks` | Directory that receives the scripts |
| `--force` | off | Overwrite hooks whose digest differs |
| `--dry-run` | off | Print the plan without touching disk |
| `--json` | off | Print the plan as JSON |

Exit codes: `0` on success, `2` when the hooks directory argument is missing, `1` on a filesystem error.

## Output format

Tab separated `action`, `name`, `digest`. Actions are `install`, `overwrite`, and `skip`. With `--json` the whole plan is printed as an object holding `hooksDir`, `targetDir`, and `entries`.

## Project layout

```
src/install.ts   planning, hashing, apply logic
src/cli.ts       argument parsing and output
tests/           node:test coverage
```

## Development and tests

```
npm test
```

The suite covers filtering, digest comparison, forced overwrite, and mode bits.

## Limitations

Hooks are copied rather than symlinked, so rerun the command after editing a source script. Mode bits are a no-op on Windows.

## License

MIT
