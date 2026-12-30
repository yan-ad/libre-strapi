import Router from '@koa/router';
import { has } from 'lodash';
import { errors, schemas, validateSchemaSync, z } from '@strapi/utils';
import type { Core } from '@strapi/types';

import createEndpointComposer from './compose-endpoint';

const { anyArray, anyFunction, anyObject, dynamic, requiredString } = schemas;

const policyOrMiddlewareSchema = dynamic((value) => {
  if (value === undefined) {
    return z.any();
  }

  if (typeof value === 'string') {
    return requiredString();
  }

  if (typeof value === 'function') {
    return anyFunction();
  }

  return z.looseObject({
    name: requiredString(),
    options: anyObject().optional(), // any options
  });
});

const routeSchema = z.looseObject({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'ALL']),
  path: requiredString(),
  handler: dynamic((value) => {
    if (typeof value === 'string') {
      return requiredString();
    }

    return Array.isArray(value) ? anyArray() : anyFunction();
  }),
  request: z
    .looseObject({
      params: anyObject().optional(),
      query: anyObject().optional(),
      body: anyObject().optional(),
    })
    .optional(),
  response: anyObject().optional(),
  responseStatus: z.number().int().min(100).max(599).optional(),
  config: z
    .looseObject({
      auth: dynamic((value) => {
        if (value === false || value === undefined) {
          return z.any();
        }

        return z.looseObject({ scope: z.array(z.string().optional()) });
      }),
      policies: z.array(policyOrMiddlewareSchema).optional(),
      middlewares: z.array(policyOrMiddlewareSchema).optional(),
    })
    .optional(),
});

const validateRoute = validateSchemaSync(routeSchema);

const validateRouteConfig = (routeConfig: Core.RouteInput) => {
  try {
    return validateRoute(routeConfig);
  } catch (error) {
    if (error instanceof errors.ValidationError) {
      throw new Error(`Invalid route config ${error.message}`);
    }

    throw error;
  }
};

const createRouteManager = (strapi: Core.Strapi, opts: { type?: string } = {}) => {
  const { type } = opts;

  const composeEndpoint = createEndpointComposer(strapi);

  const createRoute = (route: Core.RouteInput, router: Router) => {
    validateRouteConfig(route);

    // NOTE: the router type is used to tag controller actions and for authentication / authorization so we need to pass this info down to the route level
    const routeWithInfo = Object.assign(route, {
      info: {
        ...route.info,
        type: type ?? 'api',
      },
    });

    composeEndpoint(routeWithInfo, { router });
  };

  const addRoutes = (routes: Core.Router | Core.RouteInput[], router: Router) => {
    if (Array.isArray(routes)) {
      routes.forEach((route) => createRoute(route, router));
    } else if (routes.routes) {
      const subRouter = new Router({ prefix: routes.prefix });

      routes.routes.forEach((route) => {
        const hasPrefix = has(route.config, 'prefix');
        createRoute(route, hasPrefix ? router : subRouter);
      });

      return router.use(subRouter.routes(), subRouter.allowedMethods());
    }
  };

  return {
    addRoutes,
  };
};

export { validateRouteConfig, createRouteManager };
