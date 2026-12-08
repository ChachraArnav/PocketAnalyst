/** The example the story shows, asked of the Seattle sample. */
export const EXAMPLE_QUESTION = "Which kind of weather has the warmest days?";
export const EXAMPLE_SQL = `SELECT weather,
       round(avg(temp_max), 1) AS avg_high,
       count(*) AS days
FROM data
GROUP BY weather
ORDER BY avg_high DESC`;
