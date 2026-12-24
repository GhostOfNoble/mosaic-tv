// Mosaic's themed rows (Android: core/home/smart/SmartHighlightCatalog.kt), each one or two TMDB discover queries.
// In a query "," means all of and "|" any of. A theme's own `genres` make it likelier for someone who watches them.
// Hidden rows are remembered by id, so an id never changes.
export const THEMES = Object.freeze([
  {
    id: "butler_did_it",
    title: "The Butler Did It",
    movie: { genres: "9648", keywords: "12570|207046", minVotes: 150, minRating: 6 },
    show: { keywords: "12570|207046", minVotes: 50, minRating: 6 },
    genres: [9648, 80]
  },
  {
    id: "tear_jerker",
    title: "Tear Jerker",
    movie: { genres: "18", keywords: "156924|10614", minRating: 6.5, minVotes: 150 },
    show: { genres: "18", keywords: "156924|10614", minVotes: 50, minRating: 6 },
    genres: [18, 10749]
  },
  {
    id: "grab_the_tissues",
    title: "Grab the Tissues",
    movie: { genres: "18", keywords: "6564|241364|278730", minRating: 6.5, minVotes: 150 },
    show: { genres: "18", keywords: "6564|241364|278730", minVotes: 50, minRating: 6 },
    genres: [18, 10749]
  },
  {
    id: "back_to_back_action",
    title: "Back-to-Back Action",
    movie: { genres: "28", keywords: "779|10950", minRating: 6.3, minVotes: 500 },
    show: { genres: "10759", minRating: 7.0, minVotes: 300 },
    genres: [28, 10759, 53]
  },
  {
    id: "short_watches",
    title: "Short Watches",
    movie: { runtimeMin: 60, runtimeMax: 95, minRating: 6.5, minVotes: 300 },
    show: { runtimeMax: 25, minRating: 7.0, minVotes: 200 },
    genres: []
  },
  {
    id: "back_in_blood",
    title: "Back in Blood: Revenge",
    movie: { genres: "28|53|80", keywords: "9748|232766", minVotes: 300, minRating: 6 },
    show: { keywords: "9748|232766", minVotes: 100, minRating: 6 },
    genres: [28, 53, 80, 10759]
  },
  {
    id: "zero_to_hero",
    title: "Zero to Hero",
    movie: { keywords: "240|5626|4238|242214", minVotes: 200, minRating: 6 },
    show: { keywords: "240|5626|4238|242214", minVotes: 50, minRating: 6 },
    genres: []
  },
  {
    id: "hero_to_zero",
    title: "Hero to Zero",
    movie: { keywords: "199660|6974|12413", minVotes: 100, minRating: 6 },
    show: { keywords: "199660|6974|12413", minVotes: 30, minRating: 6 },
    genres: [18, 80]
  },
  {
    id: "enemies_to_lovers",
    title: "Enemies to Lovers",
    movie: { genres: "10749", keywords: "282986|282985|4516", minVotes: 50, minRating: 6 },
    show: { keywords: "282986|282985|4516", minVotes: 30, minRating: 6 },
    genres: [10749, 35]
  },
  {
    id: "love_triangle",
    title: "Love Triangle",
    movie: { genres: "10749", keywords: "128", minVotes: 200, minRating: 6 },
    show: { keywords: "128", minVotes: 100, minRating: 6 },
    genres: [10749, 18]
  },
  {
    id: "heist_night",
    title: "Heist Night",
    movie: { keywords: "10051", minVotes: 300, minRating: 6 },
    show: { keywords: "10051", minVotes: 50, minRating: 6 },
    genres: [80, 53, 28]
  },
  {
    id: "didnt_see_that_coming",
    title: "Didn't See That Coming",
    movie: { keywords: "275311", minVotes: 100, minRating: 6.5 },
    show: { keywords: "275311", minVotes: 30, minRating: 6 },
    genres: [53, 9648]
  },
  {
    id: "feel_good",
    title: "Feel-Good Picks",
    movie: { keywords: "275276", withoutGenres: "27", minVotes: 100, minRating: 6 },
    show: { keywords: "275276", minVotes: 30, minRating: 6 },
    genres: [35, 10751, 10749]
  },
  {
    id: "mind_benders",
    title: "Mind Benders",
    movie: { keywords: "12565|157171|243230", minRating: 6.8, minVotes: 500 },
    show: { keywords: "12565|157171|243230", minRating: 7.0, minVotes: 100 },
    genres: [53, 878, 9648, 10765]
  },
  {
    id: "time_loop",
    title: "Stuck in a Time Loop",
    movie: { keywords: "10854", minVotes: 100, minRating: 6 },
    show: { keywords: "10854", minVotes: 30, minRating: 6 },
    genres: [878, 10765, 35]
  },
  {
    id: "edge_of_your_seat",
    title: "Edge of Your Seat",
    movie: { genres: "53", minRating: 7.0, minVotes: 1500 },
    show: { keywords: "288394", minRating: 7.5, minVotes: 200 },
    genres: [53, 80, 9648]
  },
  {
    id: "laugh_out_loud",
    title: "Laugh Out Loud",
    movie: { genres: "35", withoutGenres: "18,27", minRating: 6.8, minVotes: 800 },
    show: { genres: "35", withoutGenres: "18", minRating: 7.5, minVotes: 300 },
    genres: [35]
  },
  {
    id: "true_story",
    title: "Based on a True Story",
    movie: { keywords: "9672", minRating: 6.8, minVotes: 500 },
    show: { keywords: "9672", minRating: 7.0, minVotes: 100 },
    genres: [18, 36]
  },
  {
    id: "coming_of_age",
    title: "Coming of Age",
    movie: { keywords: "10683", minRating: 6.8, minVotes: 500 },
    show: { keywords: "10683", minRating: 7.0, minVotes: 100 },
    genres: [18, 35]
  },
  {
    id: "survival_mode",
    title: "Survival Mode",
    movie: { keywords: "10349|3593|249530", minRating: 6.3, minVotes: 500 },
    show: { keywords: "10349|3593|249530", minVotes: 100, minRating: 6 },
    genres: [53, 28, 12]
  },
  {
    id: "lost_in_space",
    title: "Lost in Space",
    movie: { genres: "878", keywords: "252634|3801|252937", minVotes: 300, minRating: 6 },
    show: { genres: "10765", keywords: "252634|3801|252937", minVotes: 50, minRating: 6 },
    genres: [878, 10765]
  },
  {
    id: "road_trip",
    title: "Road Trip",
    movie: { keywords: "7312", minRating: 6.3, minVotes: 300 },
    show: { keywords: "7312", minVotes: 50, minRating: 6 },
    genres: [35, 18, 12]
  },
  {
    id: "bump_in_the_night",
    title: "Things That Go Bump in the Night",
    movie: { genres: "27", keywords: "3358|6152", minRating: 6.0, minVotes: 500 },
    show: { keywords: "3358|6152", minRating: 7.0, minVotes: 200 },
    genres: [27, 10765]
  },
  {
    id: "grown_up_animation",
    title: "Animation for Grown-Ups",
    movie: { genres: "16", keywords: "161919", minVotes: 100, minRating: 6 },
    show: { genres: "16", keywords: "161919", minVotes: 100, minRating: 6 },
    genres: [16, 35]
  },
  {
    id: "binge_weekend",
    title: "Binge It This Weekend",
    movie: null,
    show: { keywords: "11162", minRating: 7.3, minVotes: 200 },
    genres: [18, 80]
  },
  {
    id: "timeless_classics",
    title: "Timeless Classics",
    movie: { minRating: 7.6, minVotes: 3000, releasedBefore: "1995-01-01" },
    show: null,
    genres: []
  },
  {
    id: "hidden_gems",
    title: "Hidden Gems",
    movie: { minRating: 7.3, minVotes: 150, maxVotes: 1500, sort: "vote_average.desc" },
    show: { minRating: 7.8, minVotes: 100, maxVotes: 800, sort: "vote_average.desc" },
    genres: []
  },
  {
    id: "order_in_the_court",
    title: "Order in the Court",
    movie: { keywords: "33519|222517|11038", minRating: 6.5, minVotes: 300 },
    show: { keywords: "33519|222517|11038", minVotes: 50, minRating: 6 },
    genres: [18, 80]
  },
  {
    id: "spy_games",
    title: "Spy Games",
    movie: { keywords: "470|5265|4289", minVotes: 500, minRating: 6 },
    show: { keywords: "470|5265|4289", minVotes: 100, minRating: 6 },
    genres: [28, 53, 10759]
  },
  {
    id: "found_family",
    title: "Found Family",
    movie: { keywords: "248927|167982", minVotes: 200, minRating: 6 },
    show: { keywords: "248927|167982", minVotes: 50, minRating: 6 },
    genres: [18, 35, 10751]
  }
]);
