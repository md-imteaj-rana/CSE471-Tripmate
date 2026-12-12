export default function Loading({ children }) {
  return (
    <span className="loading" role="status">
      {children}
    </span>
  );
}
