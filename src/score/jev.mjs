// Enablement requires a separate release change. The integration must verify
// retention and permitted use, preview the exact scrubbed sample, record
// consent, disable body logs and enforce a cost limit before adding transport.
export function createJevAdapter() {
  return Object.freeze({
    enabled: false,
    evaluate() {
      return {
        status: 'disabled',
        reason: 'Privacy checks are required before hosted scoring can run.',
      };
    },
  });
}
