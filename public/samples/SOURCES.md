# Sample datasets

All three are U.S. government works (public domain), as packaged in
[vega-datasets](https://github.com/vega/vega-datasets) (BSD-3-Clause):

- `seattle-weather.csv`: daily weather in Seattle, 2012 to 2015. NOAA National Climatic Data
  Center. The `weather` column is derived from other fields by vega-datasets.
- `iowa-electricity.csv`: annual net electricity generation in Iowa by source, in thousand
  megawatt-hours, 2001 to 2017. U.S. Energy Information Administration.
- `us-employment.csv`: monthly U.S. employment by sector, in thousands, seasonally adjusted,
  2006 to 2015. U.S. Bureau of Labor Statistics.

## Made-up samples

These two files are invented for the demo. They are not real sales or real people.

- `school-supply-orders.csv`: 406 made-up orders with typical mistakes left in on purpose
  (duplicate rows, spelling variants, amounts stored as text, blank cells).
- `region-targets.csv`: a made-up lookup table of regional managers and targets, for trying
  the two-file join with the orders file.
