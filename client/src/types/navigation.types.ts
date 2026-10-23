export type NavigationItem = {
  label: string;
  to: string;
  end?: boolean;
  group?: string;
};

export type NavigationConfig = {
  title: string;
  items: NavigationItem[];
};
