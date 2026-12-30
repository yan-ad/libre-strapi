import * as React from 'react';

import { Box, Button, Flex, Grid } from '@strapi/design-system';
import { Check, Play as Publish } from '@strapi/icons';
import { IntlShape, useIntl } from 'react-intl';
import * as z from 'zod/v4';

import { TriggerWebhook } from '../../../../../../../shared/contracts/webhooks';
import { Form, FormHelpers } from '../../../../../components/Form';
import { InputRenderer } from '../../../../../components/FormInputs/Renderer';
import { Layouts } from '../../../../../components/Layouts/Layout';
import { BackButton } from '../../../../../features/BackButton';
import { requiredString } from '../../../../../utils/validation';

import { EventTableCE } from './EventsTable';
import { HeadersInput } from './HeadersInput';
import { TriggerContainer } from './TriggerContainer';

import type { Modules } from '@strapi/types';

interface WebhookFormValues {
  name: Modules.WebhookStore.Webhook['name'];
  url: Modules.WebhookStore.Webhook['url'];
  headers: Array<{ key: string; value: string }>;
  events: Modules.WebhookStore.Webhook['events'];
  contentTypeEvents: NonNullable<Modules.WebhookStore.Webhook['contentTypeEvents']>;
}

interface WebhookFormProps {
  data?: Modules.WebhookStore.Webhook;
  handleSubmit: (
    values: WebhookFormValues,
    helpers: FormHelpers<WebhookFormValues>
  ) => Promise<void>;
  isCreating: boolean;
  isTriggering: boolean;
  triggerWebhook: () => void;
  triggerResponse?: TriggerWebhook.Response['data'];
}

const WebhookForm = ({
  handleSubmit,
  triggerWebhook,
  isCreating,
  isTriggering,
  triggerResponse,
  data,
}: WebhookFormProps) => {
  const { formatMessage } = useIntl();
  const [showTriggerResponse, setShowTriggerResponse] = React.useState(false);

  /**
   * Map the headers into a form that can be used within the formik form
   */
  const mapHeaders = (headers: Modules.WebhookStore.Webhook['headers']) => {
    if (!Object.keys(headers).length) {
      return [{ key: '', value: '' }];
    }

    return Object.entries(headers).map(([key, value]) => ({ key, value }));
  };

  return (
    <Form
      initialValues={{
        name: data?.name || '',
        url: data?.url || '',
        headers: mapHeaders(data?.headers || {}),
        events: data?.events || [],
        contentTypeEvents: data?.contentTypeEvents || {},
      }}
      method={isCreating ? 'POST' : 'PUT'}
      onSubmit={handleSubmit}
      validationSchema={makeWebhookValidationSchema({ formatMessage })}
    >
      {({ isSubmitting, modified }) => (
        <>
          <Layouts.Header
            primaryAction={
              <Flex width="100%" gap={2}>
                <Button
                  onClick={() => {
                    triggerWebhook();
                    setShowTriggerResponse(true);
                  }}
                  variant="tertiary"
                  startIcon={<Publish />}
                  disabled={isCreating || isTriggering}
                  fullWidth
                >
                  {formatMessage({
                    id: 'Settings.webhooks.trigger',
                    defaultMessage: 'Trigger',
                  })}
                </Button>
                <Button
                  startIcon={<Check />}
                  type="submit"
                  disabled={!modified}
                  loading={isSubmitting}
                  fullWidth
                >
                  {formatMessage({
                    id: 'global.save',
                    defaultMessage: 'Save',
                  })}
                </Button>
              </Flex>
            }
            title={
              isCreating
                ? formatMessage({
                    id: 'Settings.webhooks.create',
                    defaultMessage: 'Create a webhook',
                  })
                : data?.name
            }
            navigationAction={
              // The back link for mobile works differently; it is placed higher up in the DOM.
              <Box display={{ initial: 'none', medium: 'block' }}>
                <BackButton fallback="../webhooks" />
              </Box>
            }
          />
          <Layouts.Content>
            <Flex direction="column" alignItems="stretch" gap={4}>
              {showTriggerResponse && (
                <TriggerContainer
                  isPending={isTriggering}
                  response={triggerResponse}
                  onCancel={() => setShowTriggerResponse(false)}
                />
              )}
              <Box background="neutral0" padding={8} shadow="filterShadow" hasRadius>
                <Flex direction="column" alignItems="stretch" gap={6}>
                  <Grid.Root gap={6}>
                    {[
                      {
                        label: formatMessage({
                          id: 'global.name',
                          defaultMessage: 'Name',
                        }),
                        name: 'name',
                        required: true,
                        size: 6,
                        type: 'string' as const,
                      },
                      {
                        label: formatMessage({
                          id: 'Settings.roles.form.input.url',
                          defaultMessage: 'Url',
                        }),
                        name: 'url',
                        required: true,
                        size: 12,
                        type: 'string' as const,
                      },
                    ].map(({ size, ...field }) => (
                      <Grid.Item
                        key={field.name}
                        col={size}
                        xs={12}
                        direction="column"
                        alignItems="stretch"
                      >
                        <InputRenderer {...field} />
                      </Grid.Item>
                    ))}
                  </Grid.Root>
                  <HeadersInput />
                  <EventTableCE />
                </Flex>
              </Box>
            </Flex>
          </Layouts.Content>
        </>
      )}
    </Form>
  );
};

const NAME_REGEX = /(^$)|(^[A-Za-z][_0-9A-Za-z ]*$)/;
const URL_REGEX = /(^$)|((https?:\/\/.*)(d*)\/?(.*))/;

const makeWebhookValidationSchema = ({ formatMessage }: Pick<IntlShape, 'formatMessage'>) => {
  const keyRequired = formatMessage({
    id: 'Settings.webhooks.validation.key',
    defaultMessage: 'Key is required',
  });
  const valueRequired = formatMessage({
    id: 'Settings.webhooks.validation.value',
    defaultMessage: 'Value is required',
  });

  return z.looseObject({
    name: requiredString(
      formatMessage({
        id: 'Settings.webhooks.validation.name.required',
        defaultMessage: 'Name is required',
      })
    ).regex(NAME_REGEX, {
      error: formatMessage({
        id: 'Settings.webhooks.validation.name.regex',
        defaultMessage:
          'The name must start with a letter and only contain letters, numbers, spaces and underscores',
      }),
    }),
    url: requiredString(
      formatMessage({
        id: 'Settings.webhooks.validation.url.required',
        defaultMessage: 'Url is required',
      })
    ).regex(URL_REGEX, {
      error: formatMessage({
        id: 'Settings.webhooks.validation.url.regex',
        defaultMessage: 'The value must be a valid Url',
      }),
    }),
    headers: z
      .array(z.looseObject({ key: z.string().nullish(), value: z.string().nullish() }))
      .superRefine((headers, ctx) => {
        // The form shows one empty row when there is no header
        if (headers.length === 1 && !headers[0].key && !headers[0].value) {
          return;
        }

        headers.forEach(({ key, value }, index) => {
          if (!key) {
            ctx.addIssue({
              code: 'custom',
              path: [index, 'key'],
              input: key,
              message: keyRequired,
            });
          }

          if (!value) {
            ctx.addIssue({
              code: 'custom',
              path: [index, 'value'],
              input: value,
              message: valueRequired,
            });
          }
        });
      }),
    events: z.array(z.any()).optional(),
    contentTypeEvents: z.record(z.string(), z.any()).optional(),
  });
};

export { WebhookForm };
export type { WebhookFormValues, WebhookFormProps };
