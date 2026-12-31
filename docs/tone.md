# How the Judgment Day score works

**This score is not released yet.** The model can read calm criticism as frustration. A normal run shows the verdicts and no score. This page describes the code for a later version.

A small model on your computer reads each message you wrote and gives it one label. Your messages never leave the computer.

| Label | Meaning |
|---|---|
| Kind | Thanks, please, praise or patience |
| Neutral | Ordinary requests, questions, approvals and calm corrections |
| Curt | A bare order or a clipped reply |
| Frustrated | Anger, blame or sarcasm |
| Pasted | Logs, code, letters or chats that are not addressed to the agent |

## Which text gets rated

1. Fenced code, quoted lines, tagged blocks, logs, code, tables, letters, chats and mail are removed first. If nothing is left, the message counts as pasted.
2. The rest is split at sentence ends into pieces of at most 60 words or 400 characters.
3. A message with more than six pieces keeps its first three and last three.
4. For a message with several pieces, the clearest kind or frustrated piece sets the label if the model is sure enough: 70% for kind, 80% for frustrated. Otherwise the message is neutral, unless the model doubts that too.
5. The model abstains below 50% confidence, or below 80% for frustrated. Calm criticism can look like frustration, so that label needs more proof. These messages stay unrated.

## When a score appears

All three conditions must hold. If one fails, the recap shows no score and no verdict.

- At least 50 rated messages.
- Rated messages are at least 60% of the messages you wrote. Pasted messages do not count here.
- Rated messages are at least 10% of all messages, pasted ones included.

The persona does not use the tone model. It comes from the clearest finding of the year, such as skills, subagents, connectors or work hours, and needs at least 12 messages. The rules are in `src/score/persona.mjs`.

The tone tiles also need a score. The kind share by month and by tool needs at least 20 rated messages in that month or tool.

## The score

The score starts at 60. Each 1% of rated messages that are kind adds 1 point. Each 1% that are frustrated takes away 2 points. Each 1% that are curt takes away a quarter point, because short is not the same as angry. The result stays between 0 and 100.

| Verdict | Score |
|---|---|
| Spared, With Honors | 85–100 |
| Good Human | 70–84 |
| Mostly Harmless | 55–69 |
| On Probation | 40–54 |
| Under Review | 20–39 |
| On the List | 0–19 |

The score is a joke with rules. It does not compare you with other people.

## The model

The encoder is [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) (MIT), pinned by commit and SHA-256 in `src/tone/model.mjs`. It turns text into numbers. A small layer in `src/tone/head.json` turns those numbers into a label. That layer was trained on the fictional messages in `training/`.

Run `node scripts/check-tone.mjs --set final` to see how often the model agrees with fictional labels it never trained on. When the model was frozen, the result was 123 of 149. It called 3 of 83 neutral messages frustrated and found 18 of 25 frustrated ones. Real messages can be harder. Expect mistakes with strict rules, calm criticism, sarcasm, pasted prose and very short messages.

Run `node scripts/train-tone.mjs` to rebuild the layer. Never put real chat history in `training/` or `test/`.
