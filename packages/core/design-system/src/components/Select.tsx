import * as React from 'react';

import * as Base from '@strapi/design-system-base';

/**
 * A selected option portals its label into the element that shows the value. React 19 does not allow
 * a portal next to plain text, and choosing the first option crashes. So the custom content gets an
 * element of its own.
 */
const wrapContent = <TValue,>(customizeContent?: (value: TValue) => React.ReactNode) =>
  customizeContent && ((value: TValue) => <span>{customizeContent(value)}</span>);

const SingleSelect = React.forwardRef<HTMLDivElement, Base.SingleSelectProps>(
  ({ customizeContent, ...props }, ref) => (
    <Base.SingleSelect
      ref={ref}
      {...props}
      // The type says string, but the content is only rendered
      customizeContent={wrapContent(customizeContent) as Base.SingleSelectProps['customizeContent']}
    />
  )
);

const MultiSelect = React.forwardRef<HTMLDivElement, Base.MultiSelectProps>(
  ({ customizeContent, ...props }, ref) => (
    <Base.MultiSelect
      ref={ref}
      {...props}
      customizeContent={wrapContent(customizeContent) as Base.MultiSelectProps['customizeContent']}
    />
  )
);

export { MultiSelect, SingleSelect };
