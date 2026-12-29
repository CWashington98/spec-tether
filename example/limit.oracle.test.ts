import { oracleProperty, pass, violation } from "@tanstack/oracles";
import { allowed } from "./src/limit";

oracleProperty({
  id: "entry-limit",
  law: {
    authority: "openspec://access:entry-threshold/at-five",
    statement: "Grant entry starting at five.",
    limits: "Integer examples 4, 5 and 6.",
  },
  owns: ["src/limit.ts"],
  histories: [4, 5, 6],
  label: (n) => String(n),
  model: (n) => n === 5 || n === 6,
  driver: (n, observe) => {
    observe("entry", allowed(n));
  },
  check: (_history, trace, expected) =>
    trace[0].value === expected
      ? pass
      : violation("entry", "unexpected decision", "limit", {
          expected,
          actual: trace[0].value,
        }),
  calibrations: [
    {
      name: "refuse five",
      history: { enumerated: 1 },
      law: "limit",
      corrupt: (t) => [{ ...t[0], value: false }],
    },
  ],
});
