import { CampusBackdrop } from "../../components/public/EvsuAssets";
import repositoryLogo from "../../assets/main_logo.png";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Search } from "lucide-react";
import { MobileAppDownload } from "../../components/public/MobileAppDownload";
import { ResearchResultList } from "../../components/public/ResearchResultItem";
import { usePublicRepository } from "../../contexts/PublicRepositoryContext";

export default function PublicHomePage() {
  const { getDepartmentCollections, getRecentlyAddedResearch, getRepositoryStatistics } = usePublicRepository();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const stats = getRepositoryStatistics();
  const departments = getDepartmentCollections();

  function search(event: FormEvent) {
    event.preventDefault();
    navigate(`/explore${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  }

  return <div className="public-container public-page">
    <section className="public-hero" aria-labelledby="home-title">
      <CampusBackdrop priority />
      <span className="public-seal-watermark public-home-logo" aria-hidden="true">
        <img src={repositoryLogo} alt="" />
      </span>
      <h1 id="home-title">EVSU <span>Research Repository</span></h1>
      <p>Discover, access, and explore scholarly research produced by the Eastern Visayas State University academic community.</p>
      <form role="search" className="public-hero-search" onSubmit={search}>
        <label htmlFor="home-query" className="sr-only">Search the repository</label>
        <span className="public-search-input">
          <Search size={18} aria-hidden="true" />
          <input id="home-query" type="search" placeholder="Search research titles, authors, keywords, or topics..."
            value={query} onChange={event => setQuery(event.target.value)} />
        </span>
        <button type="submit" className="public-button public-button-primary">Search Research</button>
      </form>
      <div className="public-hero-links">
        <Link to="/search">Advanced Search</Link>
        <Link to="/explore">Browse All Research</Link>
      </div>
    </section>

    <dl className="public-stats" aria-label="Repository statistics">
      <div><dt>Available research papers</dt><dd>{stats.papers}</dd></div>
      <div><dt>Academic departments</dt><dd>{stats.departments}</dd></div>
      <div><dt>Research collections</dt><dd>{stats.collections}</dd></div>
    </dl>

    <section className="public-section" aria-labelledby="departments-title">
      <h2 id="departments-title">Browse by Department</h2>
      <ul className="public-collections">
        {departments.map(department => <li key={department.name}>
          <h3>{department.name}</h3>
          <p>{department.count} {department.count === 1 ? "research paper" : "research papers"}</p>
          <Link className="public-text-link" to={`/explore?department=${encodeURIComponent(department.name)}`} aria-label={`Browse the ${department.name} collection`}>
            Browse collection <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
    </section>

    <section className="public-section" aria-labelledby="recent-title">
      <div className="public-section-heading">
        <h2 id="recent-title">Recently Added Research</h2>
        <Link className="public-text-link" to="/explore?sort=recent">View all <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
      <ResearchResultList records={getRecentlyAddedResearch(5)} label="Recently added research" />
    </section>

    <MobileAppDownload id="home-mobile-app-title" title="Take the repository with you" />
  </div>;
}
