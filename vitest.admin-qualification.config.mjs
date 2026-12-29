export default {
  test: {
    include: ["tests/auth/admin-operations-isolated.test.mjs"],
    fileParallelism: false,
    testTimeout: 15000,
  },
};
