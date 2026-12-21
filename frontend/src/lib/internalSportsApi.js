// Pass a user-provisioned key at runtime. Never embed a shared admin key in a public bundle.
export function createSportsClient(baseUrl, apiKey) {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  async function request(path, options = {}) {
    const response = await fetch(`${base}/api/v1${path}`, {
      ...options,
      headers: { ...options.headers, "X-API-Key": apiKey }
    });
    if (!response.ok) throw new Error(`Sports API: ${response.status}`);
    return response.json();
  }
  const id = encodeURIComponent;
  return {
    live: (sport) => request(`/matches/live${sport ? `?sport=${id(sport)}` : ""}`),
    upcoming: (filters = {}) => {
      const query = new URLSearchParams(Object.entries(filters).filter(([,v]) => v != null && v !== ""));
      return request(`/matches/upcoming?${query}`);
    },
    match: (matchId) => request(`/matches/${id(matchId)}`),
    odds: (matchId) => request(`/matches/${id(matchId)}/odds`),
    logo: (teamId) => request(`/teams/${id(teamId)}/logo`)
  };
}
