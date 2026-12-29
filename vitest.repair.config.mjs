export default {
  test: {
    include: ["tests/auth/password-reset-isolated.test.mjs"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
};
