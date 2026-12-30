# Rules for working on Rackhouse

These rules apply to every person and every AI agent working in this repository.
[SPEC.md](SPEC.md) says what to build. This file says how to work.

## The five rules

1. **Always test the implementation, and never cheat.**
2. **Test as hard as possible.**
3. **Always commit and push, so nothing gets lost.**
4. **Keep PROGRESS.md and README.md up to date at every point.**
5. **Make no mistakes.** Check your work before calling it done.

## 1. Test honestly

- Run the real thing. Code that was not run is not done.
- Never make a test pass by weakening it. Do not delete, skip or loosen a test, widen a tolerance, hard-code an expected answer, or special-case test input.
- Never fake a feature. No scripted ball paths, no hidden help for a shot, no placeholder presented as finished.
- If a test is genuinely wrong, fix it in its own commit and explain why.
- Report failures as they are, with the output. "It fails, and here is how" is useful. "Should work" is not.
- If something was not tested, say so.

## 2. Test hard

- Write tests that try to break the code: extreme power, extreme spin, touching balls, balls in pocket jaws, bad input, lost connections.
- Every bug fix starts with a test that fails because of that bug.
- **Physics:** meet every test in SPEC section 4.10. Check results against known physics, not against earlier output of our own code.
- **Rules:** cover every foul, choice and win condition in SPEC section 11, for each mode.
- **Anything visible:** open it in a real browser at phone, tablet and desktop sizes. Look at it, use it, and check the console for errors.
- **Speed:** measure against the budgets in SPEC section 9.8. Do not estimate.
- Run the full test suite before every push, not only the new tests.

## 3. Commit and push

- Commit each finished piece of work, then push it straight away. Never end a session with unpushed work.
- Keep commits small, each about one thing, with a message that says what changed and why.
- Everything pushed must build and pass its tests. If work must be saved unfinished, push it to a separate branch and start the message with `WIP:`.
- Never force-push, and never rewrite history that has been pushed.
- **This repository is public.** Never commit passwords, keys, tokens, `.env` files or personal information. Look through the staged changes before each commit.
- Only commit assets we made or are licensed to use, and record each one in `assets/LICENSES.md`.

## 4. Keep the documents true

Update these in the same commit as the work they describe:

| File | Keep it showing |
|---|---|
| `PROGRESS.md` | What is done, what is in progress, what is next, known problems, and what was tested |
| `README.md` | What the game is, how to run it, how to test it, and what works today |
| `SPEC.md` | The agreed design. Tick a box in section 19 only once that item is built and tested |

- Never mark something done that is only partly done.
- If the build has to differ from the spec, get the project owner's agreement, then update the spec.

## 5. Check before calling it done

- [ ] It does what SPEC.md says, and I read that section again to be sure
- [ ] I ran it and saw it work
- [ ] All tests pass, and none was weakened
- [ ] I tried to break it
- [ ] I read my own changes from start to finish
- [ ] PROGRESS.md and README.md are up to date
- [ ] It is committed and pushed

When unsure, check. When still unsure, ask. Do not guess.
When a mistake does happen, say so plainly, fix it, and add a test so it cannot return.

## Project-specific limits

- Physics is our own. [playpoolwith.me](https://playpoolwith.me/) is a reference for looks only, and none of its assets, names, text or code may be copied.
- `physics`, `rules` and `ai` never import graphics or app code.
- Physics code uses only `+ - * /` and `Math.sqrt`, so every device gets the same result.
- No skins, achievements, accounts, rankings or other extras. See SPEC section 2.
