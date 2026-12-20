// Old page addresses keep working.
export default {
  redirects: async () => [
    { source: "/driving", destination: "/history?source=driving", permanent: false },
    { source: "/reports", destination: "/history", permanent: false },
  ],
};
