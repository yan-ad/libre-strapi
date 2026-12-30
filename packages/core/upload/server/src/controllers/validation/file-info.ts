import { z } from '@strapi/utils';

import { cast, toNumber, toObject, toText } from './cast';

const textSchema = z.string().nullish();
const percentageSchema = z.number().min(0).max(100);

/** The file info of a JSON body: values must have the right type. */
export const fileInfoShape = {
  name: textSchema,
  alternativeText: textSchema,
  caption: textSchema,
  focalPoint: z.looseObject({ x: percentageSchema, y: percentageSchema }).nullish(),
};

const castTextSchema = cast(toText, 'string', (error) => z.string({ error }).nullish());
const castPercentageSchema = cast(toNumber, 'number', (error) =>
  z.number({ error }).min(0).max(100)
);

/** The file info of a body that can be multipart: values are cast to the right type. */
export const castFileInfoShape = {
  name: castTextSchema,
  alternativeText: castTextSchema,
  caption: castTextSchema,
  // A missing focal point is set to `null`
  focalPoint: cast(
    (value) => toObject(value) ?? null,
    'object',
    (error) =>
      z.looseObject({ x: castPercentageSchema, y: castPercentageSchema }, { error }).nullable()
  ),
};

/** A missing file info is an empty one. */
export const toFileInfo = (value: unknown) => (value === undefined ? {} : toObject(value));
