import { BrandMark } from './BrandMark';

export function AuthCard({
  title,
  subtitle,
  fields,
  submitLabel,
  onSubmit,
  footer,
  error,
  loading,
}) {
  return (
    <section className="authPage">
      <article className="authShowcase">
        <BrandMark />
        <h1>
          Managing finance
          <span> with editorial precision.</span>
        </h1>
        <p>
          A high-end reimbursement system engineered for clarity, speed, and
          uncompromising data integrity.
        </p>
      </article>

      <article className="authFormCard">
        <h2>{title}</h2>
        <p>{subtitle}</p>
        <form className="form" onSubmit={onSubmit}>
          {fields}
          <button className="button" type="submit" disabled={loading}>
            {loading ? 'Please wait...' : submitLabel}
          </button>
        </form>
        {error ? <p className="error">{error}</p> : null}
        {footer ? <div className="authFooter">{footer}</div> : null}
      </article>
    </section>
  );
}
