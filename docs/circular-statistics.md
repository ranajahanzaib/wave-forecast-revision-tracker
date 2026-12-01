# Circular statistics

Wave direction is an angle on a circle. The signed shortest revision is:

```text
((current - previous + 180) mod 360) - 180
```

The output interval is `[-180°, 180°)`. Thus 350° to 10° is +20°; 10° to 350° is −20°.

Circular mean uses average sine and cosine components and returns `atan2(mean sine, mean cosine)` normalized to `[0°, 360°)`. Mean resultant length `R` ranges from zero (dispersed directions) to one (identical directions). Circular variance is `1 - R`; circular standard deviation is `sqrt(-2 ln R)` radians converted to degrees. The mean direction is undefined when the resultant vector is effectively zero.

Open-Meteo describes marine wave directions as the direction waves come from, with north at 0° and east at 90°. A directional change is not a geographic propagation arrow or a current vector.
