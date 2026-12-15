export type SP = Record<string, string | string[] | undefined>;
export type ListProps = { searchParams: Promise<SP> };
export type IdProps = { params: Promise<{ id: string }>; searchParams: Promise<SP> };
