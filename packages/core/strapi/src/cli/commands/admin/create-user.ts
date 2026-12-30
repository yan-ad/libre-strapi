import { createCommand } from 'commander';
import { z } from '@strapi/utils';
import _ from 'lodash';
import type { QuestionCollection } from 'inquirer';
import { createStrapi, compileStrapi } from '@strapi/core';

import { runAction } from '../../utils/helpers';
import { getInquirer } from '../../utils/get-inquirer';
import type { StrapiCommand } from '../../types';
import { emailValidator, getError, validateEmailAnswer } from './validation';

interface CmdOptions {
  email?: string;
  password?: string;
  firstname?: string;
  lastname?: string;
  passwordStdin?: boolean;
}

const passwordValidator = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .regex(/[a-z]/, 'Password must contain at least one lowercase character')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase character')
  .regex(/\d/, 'Password must contain at least one number')
  // The login form removes line breaks, so an admin created with one could not log in, for
  // example with `Secret12\r` read from a CRLF file on stdin. Other characters, such as a tab,
  // are accepted, as they were before `--password-stdin`.
  .refine((value) => /[\r\n]/.test(value) === false, 'Password must not contain line breaks');

const adminCreateSchema = z.object({
  // The first error is shown: keep the password first
  password: passwordValidator.optional(),
  email: emailValidator.optional(),
  firstname: z
    .string('First name is required')
    .refine((value) => value.trim() !== '', 'First name is required'),
  lastname: z.string().optional(),
});

interface Answers {
  email: string;
  password: string;
  firstname: string;
  lastname: string;
  confirm: boolean;
}

/**
 * It's not an observable, in reality this is
 * `ReadOnlyArray<DistinctQuestion<Answers>>`
 * but then the logic of the validate function needs to change.
 */
const promptQuestions: QuestionCollection<Answers> = [
  {
    type: 'input',
    name: 'email',
    message: 'Admin email?',
    validate: validateEmailAnswer,
  },
  {
    type: 'password',
    name: 'password',
    message: 'Admin password?',
    validate: (value: string) => getError(passwordValidator, value) ?? true,
  },
  { type: 'input', name: 'firstname', message: 'First name?' },
  { type: 'input', name: 'lastname', message: 'Last name?' },
  {
    type: 'confirm',
    name: 'confirm',
    message: 'Do you really want to create a new admin?',
  },
];

async function createAdmin({ email, password, firstname, lastname }: CmdOptions) {
  const appContext = await compileStrapi();
  const app = await createStrapi(appContext).load();

  const user = await app.service('admin::user').exists({ email });

  if (user) {
    console.error(`User with email "${email}" already exists`);
    process.exit(1);
  }

  const superAdminRole = await app.service('admin::role').getSuperAdmin();

  await app.service('admin::user').create({
    email,
    firstname,
    lastname,
    isActive: true,
    roles: [superAdminRole.id],
    ...(password && { password, registrationToken: null }),
  });

  console.log(`Successfully created new admin`);
  process.exit(0);
}

/**
 * Reads the whole of stdin. One line break at the end is removed, so `echo` and a heredoc work.
 * A byte order mark at the start is removed too: an encoding with one, for example in a
 * PowerShell pipe, puts U+FEFF before the password.
 */
const readPasswordFromStdin = async () => {
  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r?\n$/, '');
};

/**
 * Create new admin user
 */
const action = async (cmdOptions: CmdOptions = {}) => {
  const { passwordStdin } = cmdOptions;
  let { email, password, firstname, lastname } = cmdOptions;

  // `--password-stdin` keeps the password out of the process list and the shell history, for
  // example when create-strapi-app creates the first admin. An empty stdin fails the password
  // rules, as an empty `--password` does.
  if (passwordStdin) {
    if (password !== undefined) {
      console.error('Use --password or --password-stdin, not both');
      process.exit(1);
    }

    password = await readPasswordFromStdin();
  }

  if (
    !passwordStdin &&
    _.isEmpty(email) &&
    _.isEmpty(password) &&
    _.isEmpty(firstname) &&
    _.isEmpty(lastname) &&
    process.stdin.isTTY
  ) {
    const inquirer = await getInquirer();
    const inquiry = await inquirer.prompt(promptQuestions);

    if (!inquiry.confirm) {
      process.exit(0);
    }

    ({ email, password, firstname, lastname } = inquiry);
  }

  const error = getError(adminCreateSchema, { email, password, firstname, lastname });

  if (error !== undefined) {
    console.error(error);
    process.exit(1);
  }

  return createAdmin({ email, password, firstname, lastname });
};

/**
 * `$ strapi admin:create-user`
 */
const command: StrapiCommand = () => {
  return createCommand('admin:create-user')
    .alias('admin:create')
    .description('Create a new admin')
    .option('-e, --email <email>', 'Email of the new admin')
    .option('-p, --password <password>', 'Password of the new admin')
    .option('--password-stdin', 'Read the password of the new admin from stdin')
    .option('-f, --firstname <first name>', 'First name of the new admin')
    .option('-l, --lastname <last name>', 'Last name of the new admin')
    .action(runAction('admin:create-user', action));
};

export { action, command };
