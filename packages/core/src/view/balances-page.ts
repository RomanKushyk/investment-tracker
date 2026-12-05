/** The Balances table's rows per page: the server cuts `GET /view/balances` by it and the screen
 *  reads the pages by it, so neither can disagree with the other. More than a box-full, so the second
 *  page is asked for only once the reader scrolls (`balances-page-rule.test.ts`). A module of its own
 *  so a test can move it. */
export const BALANCES_PAGE_SIZE = 50;
