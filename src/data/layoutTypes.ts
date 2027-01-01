// The real layout of an airport (OpenStreetMap, 2027-01-01), in metres around its middle, x to the east, y to the south.
// Lines and outlines are flat lists: x1, y1, x2, y2 …

/** Where an aircraft stands: its nose, and the direction the nose points (degrees, 0 = east, 90 = south). */
export interface LayoutStand {
  ref: string;
  x: number;
  y: number;
  h: number;
  /** Room for a wide-body. */
  wide?: true;
  /** At a terminal building, and which one (index in `terminals`). */
  contact?: true;
  b?: number;
  /** The gate next to it, when it is called differently. */
  gate?: string;
}

export interface AirportLayout {
  id: string;
  /** Width and height of the airport. */
  size: [number, number];
  field: number[][];
  runways: { ref: string; w: number; line: number[] }[];
  taxi: number[][];
  aprons: number[][];
  terminals: { name: string; ring: number[] }[];
  hangars: number[][];
  bridges: number[][];
  stands: LayoutStand[];
}
