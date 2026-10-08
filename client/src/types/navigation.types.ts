export type NavigationItem = {
  label: string;
  to: string;
  end?: boolean;
};

export type NavigationConfig = {
  title: string;
  items: NavigationItem[];
};
