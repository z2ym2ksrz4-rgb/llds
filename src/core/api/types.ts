/** Focus point of a photo: fractions of width/height where the important part is (faces). */
export type Focus = { x: number; y: number };

export type Role = "dancer" | "trainer" | "assistant";
export type PersonStatus = "pending" | "approved" | "rejected" | "inactive";
export type TeamCategory = "mini" | "kids" | "junior" | "adult" | "mixed";

export type Person = {
  id: string;
  school_id: string;
  user_id: string | null;
  last_seen_at?: string | null; first_seen_at?: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  birth_year: number | null;
  birth_date?: string | null;   // yyyy-mm-dd; birth_year is derived from it
  status: PersonStatus;
  is_admin: boolean;
  photo_consent: boolean | null;
  photo_consent_at?: string | null;
  photo_path?: string | null;     // storage path (private bucket) – API fills photo_url with a signed URL
  photo_url?: string | null;
  bio?: string | null;             // "about me", optional
  wished_roles: string[];
  wished_teams: string | null;
  supervised_by: string | null;
  source?: "app" | "web" | "invite" | "admin";
  notify_prefs?: NotifyPrefs | null;  // {on, kinds:{message:false,…}} – missing kind = on
  created_at: string;
};

/** Notification preferences: master switch + per kind. A kind that is not listed is on. */
export type NotifyPrefs = { on?: boolean; kinds?: Record<string, boolean>; asked?: boolean; mail?: boolean };   // mail: e-mail for the important things (sign-ups, audition results, payment requests); missing = on

/** Admin-customised look of the app (Admin → Tilpas appen). Stored on school.appearance; readable without login (login image). */
export type CustomBox = { id: string; title: string; body: string; image?: string | null; link?: string | null; linkLabel?: string | null; tab?: string | null };
/** Room used by pictures and videos (Admin → App insights). */
export type StorageUsage = { bytes: number; files: number; video_bytes: number; image_bytes: number; limit_bytes: number; mails_24h?: number; mail_limit_day?: number };
export type Insights = {
  members: number; with_login: number; never_logged_in: number; live_24h: number; active_7d: number; active_30d: number; inactive_30d: number; pending: number; no_team: number;
  posts_30d: number; comments_30d: number; messages_30d: number; threads_30d: number; bookings_30d: number; absences_30d: number; feedback_total: number; feedback_unread: number;
  never_list: { id: string; name: string; since: string }[]; inactive_list: { id: string; name: string; last: string }[]; no_team_list: { id: string; name: string }[];
};
export type AuditionStatus = "applied" | "invited" | "selected" | "waitlist" | "declined" | "accepted" | "withdrawn";
export type AuditionCandidate = { id: string; team_id: string; person_id: string; person_name: string; birth_year: number | null; status: AuditionStatus; round?: number; current_round?: boolean; scores: Record<string, number>; note: string | null; created_at: string; decided_at: string | null; results_sent_at: string | null; responded_at: string | null;
  team_name: string; audition_video_url: string | null; audition_text: string | null; audition_event_id: string | null; audition_sent_at: string | null; audition_at: string | null; audition_place: string | null;
  /** a place on another team offered by the administrator to a dancer who was not picked (0089); the dancer sees it once it is sent */
  offer_team_id?: string | null; offer_team_name?: string | null; offer_status?: "offered" | "accepted" | "declined" | null; offer_sent_at?: string | null;
  /** the payment request went out (when the team was published); pay_due = accepted, requested and no payment chosen yet */
  pay_requested_at?: string | null; pay_due?: boolean;
  /** the dancer is under 18 and has a parent in the app: the parent answers a binding place and pays (0091) */
  needs_parent?: boolean };
export type Feedback = { id: string; person_id: string | null; person_name: string | null; mood: "love" | "ok" | "meh"; body: string; context: string | null; created_at: string; read_at: string | null };

/** What a payment is for – decides which MobilePay box it goes to. */
export type PayKind = "shop" | "punch" | "event" | "season";
/** One MobilePay box: a description for the admin, the box number (amount and reference are then pre-filled) and/or an uploaded QR picture. */
export type PayCode = { id: string; label: string; number?: string | null; image?: string | null; link?: string | null; dummy?: boolean };
export type Appearance = {
  pay?: { codes: PayCode[]; use?: Partial<Record<PayKind, string>> };   // Admin → Betalinger → MobilePay-koder
  home?: string[];           // order of Home sections (keys from HOME_SECTIONS plus "box:<id>"); unknown keys appended in default order
  hidden?: string[];         // section keys hidden for everyone
  boxes?: CustomBox[];
  images?: { login?: string | null; hero?: string | null };  // catalog key or URL
  websiteGallery?: string[];  // image refs (catalog key, art/catalog path or URL) for the carousel on the website front page
  website?: { hero?: string | null; videoPoster?: string | null; app?: string | null; band?: string | null; video?: string | null };  // front-page images + video URL (Tilpas appen → Website)
  texts?: Record<string, string>;  // text overrides: "site.<hook>" (website front page) and "app.<key>" (login/registration texts); missing = default
  pages?: Record<string, { texts?: Record<string, string>; images?: Record<string, string> }>;  // per website page: overrides keyed by data-e / data-ei (see site-manifest.generated.json)
};

export type Team = {
  id: string;
  name: string;
  style: string | null;
  category: TeamCategory;
  level: string | null;
  closed: boolean;
  parents_see_video: boolean;
  punch_card_open: boolean;
  color: string | null;
  sort: number;
  visibility?: "public" | "private";
  description?: string | null;
  cover_path?: string | null;
  cover_url?: string | null;
  price_full?: number | null; price_half?: number | null; price_signup?: number | null; price_note?: string | null; installments_allowed?: boolean;
  admission?: "open" | "tryout" | "audition";   // how dancers get on the team (badge on website + app)
  admission_note?: string | null;
  audition_stage?: "none" | "signup" | "review" | "answers" | "published";   // one audition process in four steps, kept by the server (0090)
  hidden?: boolean;               // audition mode: only the team's trainers and administrators see inside the team (0086)
  audition_open?: boolean;       // admin has opened auditions for this team – until then nothing about audition is shown
  signup_open?: boolean;         // false = visible but cannot be joined (season break / team not opened yet)
  audition_video_url?: string | null; audition_text?: string | null; audition_event_id?: string | null; audition_sent_at?: string | null; audition_round?: number;
  photos?: string[];            // Line's own photos of the team (website URLs); a second one is shown under "Om holdet"
  gallery?: string[];           // pictures for the Home carousel, chosen by admin/trainer (catalog keys, art/ paths or URLs); empty = random pick
  about_url?: string | null;    // admin-chosen image under "Om holdet" (null = automatic)
  focus?: Focus | null;         // where the important part of the cover photo is (0–1 × 0–1); null = upper third
  alt_url?: string | null;      // the raw cover_url when a real cover_path photo overrides it – shown as a mood image on the team page
  price?: string | null;
  years?: string | null;
  day_time?: string | null;
};

export type Membership = { person_id: string; team_id: string; role: Role };

export type Me = {
  person: Person;
  children: Person[];
  memberships: Membership[]; // for me and my children
  teams: Team[];             // teams visible to me
};

export type SignUpInput = {
  firstName: string;
  lastName: string;
  phone: string;
  birthYear: number | null;
  birthDate: string | null;     // yyyy-mm-dd
  roles: ("parent" | "dancer" | "trainer" | "assistant")[];
  wishedTeams: string;
  children: { firstName: string; birthYear: number; birthDate: string }[];
  parentEmail?: string | null;   // 13–14-year-old dancers: the parent who must confirm
};

export type PendingPerson = Person & { children: Person[] };
export type WebSignup = { id: string; dancer_id: string; contact_id: string; team_id: string; team_name: string; dancer_name: string; contact_name: string; email: string | null; phone: string | null; plan: "full" | "half" | "rates" | string | null; amount_dkk: number | null; amount_before_dkk?: number | null; discount_pct?: number; source?: "web" | "admin" | "app"; message?: string | null; installments?: number; fee_dkk?: number; per_rate_dkk?: number | null; rates_paid?: number; price_note?: string | null; reference: string; note: string | null; status: "awaiting_payment" | "paid" | "cancelled"; claimed_paid_at: string | null; created_at: string };

export interface Api {
  /** auth */
  sessionEmail(): Promise<string | null>;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  /** store-review accounts only (review*@ilumie.com): password instead of a one-time code */
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Native deep link (Universal/App Link) carrying Supabase auth tokens (#access_token=…) – sets the session. Returns true if handled. */
  handleAuthUrl(url: string): Promise<boolean>;
  signOut(): Promise<void>;
  onAuthChange(cb: () => void): () => void;
  /** me */
  getMe(): Promise<Me | null>;
  /** Admin: the profile exactly as another person sees it ("Vis appen som" with real test personas). */
  getMeFor(personId: string): Promise<Me>; // null = signed in but no person yet
  updateNotifyPrefs(prefs: NotifyPrefs): Promise<void>;
  deleteMyAccount(): Promise<void>;
  /* sign-ups made on the website (no app): season payment via MobilePay, Line confirms */
  listWebSignups(): Promise<WebSignup[]>;
  setWebSignupStatus(id: string, status: "awaiting_payment" | "paid" | "cancelled"): Promise<void>;
  listMyPayments(): Promise<WebSignup[]>;                       // season payments for me / my children (web sign-ups + admin requests)
  claimPaymentPaid(id: string): Promise<void>;                  // "Jeg har betalt" on a season payment
  appSignupTeam(teamId: string, personId: string, plan: string): Promise<{ id: string; reference: string; amount_dkk: number | null; amount_before_dkk: number | null; discount_pct: number; team: string; installments?: number; fee_dkk?: number; per_rate_dkk?: number | null; note?: string | null }>;
  requestPayment(input: { team_id: string; person_ids: string[]; plan: string; amount_dkk: number; discount_pct: number; message?: string | null }): Promise<number>;   // person + children without own login + auth user; throws 'last admin'
  /** Photo consent for oneself or one's child (asked at first login, changeable in Min profil). */
  setPhotoConsent(personId: string, ok: boolean): Promise<void>;
  getAppearance(): Promise<Appearance>;      // works before login (anon)
  saveAppearance(a: Appearance): Promise<void>; // admin
  signUp(input: SignUpInput): Promise<void>;
  /** admin */
  listPending(): Promise<PendingPerson[]>;
  listTeams(): Promise<Team[]>;
  approve(personId: string, memberships: { team_id: string; role: Role }[], isAdmin?: boolean): Promise<void>;
  reject(personId: string): Promise<void>;
  /** Admin invites a person (optionally a parent with children); everyone is created approved and the adult gets a welcome mail with the app link. */
  invitePerson(input: InviteInput): Promise<string>;
  resendInvite(personId: string): Promise<void>;
  /** create the household exactly like invitePerson, but hold the invitation mail (roll-out in waves) */
  invitePersonQuiet(input: InviteInput): Promise<string>;
  /** send the invitation to everyone on the team (members with e-mail + dancers' parents) who has not got one; again = also those waiting 7+ days */
  inviteTeam(teamId: string, again?: boolean): Promise<number>;
  /** remind everyone whose payment has waited 7+ days (once a week at most per payment); returns how many were reminded */
  remindUnpaid(teamId?: string | null): Promise<number>;
  teamInviteStatus(): Promise<TeamInviteStatus[]>;
  logClientError(e: { message: string; stack?: string | null; url?: string | null }): Promise<void>;
  listClientErrors(): Promise<ClientError[]>;
  /** parent confirms a 13–14-year-old's own registration (guardian.confirmed + supervised_by) */
  confirmChild(childId: string): Promise<void>;
  /** admin: give an existing person (imported dancer, child, trainer) an e-mail and send the invitation; <18 becomes a supervised login under the guardian */
  inviteExisting(personId: string, email: string): Promise<void>;
  /** status of the latest mail sent about this person: 'sent' | 'queued' | 'no_key' | 'error: …' | null (admin only) */
  lastMailStatus(personId: string): Promise<string | null>;
}

export type InviteInput = { first_name: string; last_name: string; email: string; phone: string; is_parent: boolean; memberships: { team_id: string; role: Role }[]; children: { id?: string; first_name: string; birth_date: string; memberships: { team_id: string; role: Role }[] }[]; message?: string | null };

/* ---------------- phase 2: schedule, rooms, bookings, absence, attendance ---------------- */
export type Room = { id: string; name: string; sort: number };

export type Busy = { room_id: string; starts_at: string; ends_at: string };
export type Session = {
  id: string;
  team_id: string | null;
  team_name: string | null;
  room_id: string | null;
  room_name: string | null;
  title: string | null;
  starts_at: string; // ISO
  ends_at: string;
  trainer_id: string | null;
  trainer_name: string | null;
  substitute_id: string | null;
  substitute_name: string | null;
  assistant_id?: string | null;
  assistant_name?: string | null;
  lesson_plan: string | null;
  lesson_plan_read_at: string | null;
  cancelled: boolean;
  cancel_note: string | null;
  weekly_rule_id: string | null;
  substitute_wanted: boolean;
  moved?: boolean; // differs from the weekly rule's usual slot (server-computed)
};

export type SessionInput = {
  team_id: string | null;
  room_id: string | null;
  title?: string | null;
  starts_at: string;
  ends_at: string;
  trainer_id?: string | null;
  assistant_id?: string | null;
  repeatWeeklyUntil?: string | null; // ISO date → generates one session per week incl. the first
};

export type Booking = {
  id: string; room_id: string; room_name: string; person_id: string; person_name: string;
  title: string; starts_at: string; ends_at: string; status: "pending" | "approved" | "rejected";
};

export type Absence = { id: string; session_id: string; person_id: string; reason: string | null; note: string | null };

export type RosterEntry = { person_id: string; name: string; birth_year: number | null; role: Role; present: boolean | null; absence: Absence | null; via_punch: boolean };

export type TeamInput = Partial<Pick<Team, "name" | "style" | "category" | "level" | "closed" | "parents_see_video" | "punch_card_open" | "color" | "about_url" | "photos" | "signup_open" | "audition_open" | "description" | "cover_url" | "focus" | "admission" | "admission_note" | "price_full" | "price_half" | "price_signup" | "price_note" | "installments_allowed" | "price">> & { max_dancers?: number | null; visibility?: "public" | "private"; archived?: boolean };

export type SiteTrainer = { id: string; name: string; show: boolean; title: string | null; bio: string | null; app_bio: string | null; photo: string | null; sort: number; has_login: boolean; teaches: string | null };
export type Closure = { id: string; name: string; from_date: string; to_date: string; team_ids: string[] | null; removed_count: number };
export type Member = Person & { memberships: Membership[]; children: Person[]; parents: Person[] };

export interface Api {
  /* rooms & schedule */
  listRooms(): Promise<Room[]>;
  listSessions(fromIso: string, toIso: string): Promise<Session[]>;
  /** rooms taken by trainings I am not allowed to see (hidden teams): time and room only */
  listBusy(fromIso: string, toIso: string): Promise<Busy[]>;
  /** admin: put a team in audition mode (hidden) or publish it again */
  setTeamHidden(teamId: string, hidden: boolean): Promise<void>;
  getSession(id: string): Promise<Session | null>;
  createSession(input: SessionInput): Promise<void>;
  updateSession(id: string, patch: Partial<SessionInput> & { lesson_plan?: string | null; cancelled?: boolean; cancel_note?: string | null; substitute_wanted?: boolean; substitute_id?: string | null; lesson_plan_read_at?: string | null }, scope?: "one" | "future", opts?: { skipIds?: string[] }): Promise<void>;
  deleteSession(id: string, scope?: "one" | "future"): Promise<void>;
  /* ferier og fridage: periods without fixed trainings (whole school or chosen teams) */
  listClosures(): Promise<Closure[]>;
  /** How many coming fixed trainings the period would remove. */
  closurePreview(from: string, to: string, teamIds: string[] | null): Promise<{ sessions: number; teams: number }>;
  saveClosure(input: { id?: string | null; name: string; from_date: string; to_date: string; team_ids: string[] | null }): Promise<{ id: string; removed: number }>;
  deleteClosure(id: string, restore: boolean): Promise<{ restored: number }>;
  /* bookings */
  listBookings(fromIso: string, toIso: string): Promise<Booking[]>;
  /** Approval follows the person the room is booked FOR: admin/trainer/assistant → approved at once, everyone else → pending. force_pending (preview as dancer/parent) always queues it. */
  createBooking(input: { room_id: string; title: string; starts_at: string; ends_at: string; person_id: string; force_pending?: boolean }): Promise<Booking>;
  setBookingStatus(id: string, status: Booking["status"]): Promise<void>;
  deleteBooking(id: string): Promise<void>;
  /* absence & attendance */
  listAbsences(sessionIds: string[]): Promise<Absence[]>;
  reportAbsence(sessionId: string, personId: string, reason: string | null, note: string | null): Promise<void>;
  withdrawAbsence(sessionId: string, personId: string): Promise<void>;
  roster(sessionId: string): Promise<RosterEntry[]>;
  saveAttendance(sessionId: string, entries: { person_id: string; present: boolean }[]): Promise<void>;
  settleAttendance(): Promise<number>;   // "present unless absent": records presence for ended trainings so emblems count by themselves (idempotent)
  /* teams & members (admin/staff) */
  createTeam(input: TeamInput & { name: string }): Promise<Team>;
  updateTeam(id: string, patch: TeamInput): Promise<void>;
  /** Admin or the team's trainer/assistant: pictures for the Home carousel. */
  setTeamGallery(teamId: string, refs: string[]): Promise<void>;
  /** Trainer or admin changes a picture on the team page. ref = URL or art/catalog path. */
  setTeamImage(teamId: string, kind: "cover" | "about", ref: string): Promise<void>;
  listMembers(): Promise<Member[]>;
  setMemberships(personId: string, memberships: { team_id: string; role: Role }[]): Promise<void>;
  /** Admin: replace the set of children linked to a parent (guardian rows). */
  setGuardians(parentId: string, childIds: string[]): Promise<void>;
  /** Admin: create a child without login, linked to a parent, on the given teams as dancer. Returns the child's id. */
  createChild(input: { parent_id: string; first_name: string; last_name: string; birth_date: string | null; team_ids: string[] }): Promise<string>;
  /** Admin: edit basic person fields. */
  updatePerson(personId: string, patch: { first_name?: string; last_name?: string; birth_date?: string | null; phone?: string | null; bio?: string | null; photo_path?: string | null; email?: string | null }): Promise<void>;
  /** profile picture for me or my child: downscaled, stored privately; returns the storage path (also written to person.photo_path) */
  uploadAvatar(personId: string, file: File): Promise<string>;
  setPersonStatus(personId: string, status: PersonStatus): Promise<void>;
  /** Fold a duplicate profile into the one that stays (teams, children, history, website profile, login); the duplicate is removed. */
  mergePerson(keepId: string, dropId: string): Promise<void>;
  setAdmin(personId: string, isAdmin: boolean): Promise<void>;
  staffList(): Promise<Person[]>; // trainers + assistants + admins (for trainer/substitute pickers)
  /* supervised child login */
  grantChildLogin(childId: string, email: string): Promise<void>;
  revokeChildLogin(childId: string): Promise<void>;
}

/* ---------------- phase 3: team rooms, messages, folders, video, notes ---------------- */
export type Channel = "team" | "school" | "trainers";
export type MediaRef = { path: string; kind: "image" | "video"; url?: string };

export type Post = {
  id: string; team_id: string | null; team_name: string | null; channel: Channel;
  author_id: string; author_name: string; body: string; media: MediaRef[];
  official: boolean; visibility: "private" | "public"; hidden: boolean; created_at: string; comment_count: number;
};
export type Comment = { id: string; post_id: string; author_id: string; author_name: string; body: string; hidden: boolean; created_at: string };
export type Report = {
  id: string; post_id: string | null; comment_id: string | null; reporter_name: string; reason: string | null;
  excerpt: string; author_name: string; team_id: string | null; hidden: boolean; resolved_at: string | null; created_at: string;
};
export type Audience = { all?: boolean; teams?: string[] };
export type MessageComment = { id: string; message_id: string; author_id: string; author_name: string; body: string; created_at: string };
export type Message = { id: string; author_name: string; title: string; body: string; audience: Audience; needs: "read" | "accept"; created_at: string; acted_at: string | null };
export type MessageStatus = { person_id: string; name: string; acted_at: string | null };
/* direct conversations ("Skriv til træneren") */
export type TeamStaff = { person_id: string; name: string; role: "trainer" | "assistant" | "admin"; is_admin: boolean };
export type Thread = { id: string; team_id: string | null; subject: string; created_by: string; created_by_name: string; participants: string[]; participant_names: string[]; last_body: string | null; last_sender_name: string | null; message_count: number; unread: boolean; created_at: string; last_at: string };
export type ThreadMessage = { id: string; thread_id: string; sender_id: string; sender_name: string; body: string; created_at: string };

export type Folder = { id: string; team_id: string; name: string; staff_only: boolean; media_count: number; cover_path: string | null; cover_url?: string | null; created_at: string };
export type MediaItem = { id: string; folder_id: string; uploader_id: string; uploader_name: string; storage_path: string; kind: "image" | "video"; url: string; created_at: string; sort?: number };
export type Formation = { label: string; positions: { initials: string; x: number; y: number }[] };
/* formation tool (own screen, independent of videos) */
export type Spot = { key: string; label: string; name: string; x: number; y: number };   // x 0..1 left→right, y 0..1 back→front
export type Frame = { id: string; label: string; at?: string | null; positions: Spot[] };
export type Marker = { key: string; label: string; name: string };
export type FormationSet = { id: string; team_id: string; title: string; created_by: string; frames: Frame[]; markers?: Marker[]; created_at: string; updated_at: string };
export type TeamDancer = { person_id: string; name: string; initials: string };
export type Video = { id: string; team_id: string; uploader_id: string; uploader_name: string; title: string; storage_path: string; url: string; duration_s: number | null; formations: Formation[]; notes?: string | null; created_at: string };
export type Note = { id: string; team_id: string; dancer_id: string; dancer_name: string; author_id: string; author_name: string; body: string; created_at: string };

export interface Api {
  /* posts */
  listPosts(channel: Channel, teamId?: string | null): Promise<Post[]>;
  createPost(input: { team_id: string | null; channel: Channel; body: string; files: File[]; official?: boolean; visibility?: "private" | "public" }): Promise<void>;
  updatePost(id: string, patch: { hidden?: boolean; official?: boolean; visibility?: "private" | "public"; body?: string }): Promise<void>;
  deletePost(id: string): Promise<void>;
  listComments(postId: string): Promise<Comment[]>;
  addComment(postId: string, body: string): Promise<void>;
  setCommentHidden(id: string, hidden: boolean): Promise<void>;
  report(target: { post_id?: string; comment_id?: string }, reason: string | null): Promise<void>;
  listReports(): Promise<Report[]>;
  resolveReport(id: string, action: "hide" | "keep"): Promise<void>;
  /* official messages */
  listMessages(): Promise<Message[]>;
  sendMessage(input: { title: string; body: string; audience: Audience; needs: "read" | "accept" }): Promise<void>;
  ackMessage(id: string): Promise<void>;
  messageStatus(id: string): Promise<MessageStatus[]>;
  /* comments under a trainer's team message */
  listMessageComments(messageId: string): Promise<MessageComment[]>;
  addMessageComment(messageId: string, body: string): Promise<void>;
  deleteMessageComment(id: string): Promise<void>;
  /* conversations */
  teamStaff(teamId: string): Promise<TeamStaff[]>;
  listThreads(): Promise<Thread[]>;
  createThread(input: { team_id: string | null; subject: string; body: string; participant_ids: string[] }): Promise<Thread>;
  listThreadMessages(threadId: string): Promise<ThreadMessage[]>;
  replyThread(threadId: string, body: string): Promise<void>;
  markThreadRead(threadId: string): Promise<void>;
  /* folders & media */
  listFolders(teamId: string): Promise<Folder[]>;
  createFolder(teamId: string, name: string, staffOnly: boolean): Promise<void>;
  listMedia(folderId: string): Promise<MediaItem[]>;
  uploadMedia(folderId: string, files: File[], onProgress?: (sentBytes: number, totalBytes: number) => void): Promise<void>;
  deleteMedia(id: string): Promise<void>;
  /** staff: order of images in a folder (ids in display order) */
  setMediaOrder(folderId: string, ids: string[]): Promise<void>;
  /** staff: make a folder image the team's front photo (null = back to automatic) */
  setTeamCover(teamId: string, storagePath: string | null): Promise<void>;
  /* choreography */
  listVideos(teamId: string): Promise<Video[]>;
  uploadVideo(teamId: string, title: string, file: File, notes?: string | null, onProgress?: (sentBytes: number, totalBytes: number) => void): Promise<void>;
  updateVideo(id: string, patch: { title?: string; formations?: Formation[]; notes?: string | null }): Promise<void>;
  deleteVideo(id: string): Promise<void>;
  /* trainer notes */
  listNotes(teamId: string, dancerId?: string): Promise<Note[]>;
  addNote(teamId: string, dancerId: string, body: string): Promise<void>;
  deleteNote(id: string): Promise<void>;
}

/* ---------------- phase 4: events, shop, punch cards, milestones, notifications ---------------- */
export type EventKind = "competition" | "show" | "workshop" | "social";
export type Event = {
  image_key?: string | null;        // catalogue image (public/art/catalog) chosen by the admin; null = automatic
  focus?: Focus | null;             // focus point of the picture (0–1 × 0–1)
  id: string; title: string; kind: EventKind; starts_at: string; ends_at: string | null; place: string | null; meet_time: string | null;
  featured?: boolean; featured_until?: string | null;   // boosted on the website front page (optionally until a date)
  web_signup?: boolean; max_participants?: number | null; guests?: number;   // open for sign-up from the website; capacity; number of website participants
  team_ids: string[]; team_names: string[] | null; person_ids?: string[]; person_names?: string[] | null; plan: { time: string; text: string }[]; pack_list: string[]; info: string | null;
  signup_deadline: string | null; price_dkk: number | null; visibility: "private" | "public"; signups: number; created_at: string; mySignups?: number; myUnpaid?: number; myClaimed?: number;   // my/children's sign-ups: not yet paid / paid but awaiting Line's confirmation
};
export type EventInput = Omit<Event, "id" | "signups" | "guests" | "team_names" | "person_names" | "created_at" | "mySignups" | "myUnpaid" | "myClaimed">;
/** A participant signed up from the website – not a user. person_id is set when the e-mail belongs to a member (info only). */
export type EventGuest = { id: string; event_id: string; first_name: string; last_name: string; birth_date: string | null; contact_name: string | null; email: string; phone: string | null; note: string | null; person_id: string | null; amount_dkk: number | null; reference: string; paid: boolean; created_at: string };
export type EventSignup = { event_id: string; person_id: string; person_name: string; team_name: string | null; paid: boolean; claimed_paid_at?: string | null; created_at: string };

export type Product = { id: string; name: string; price_dkk: number; sizes: string[]; stock: number | null; image_path: string | null; image_url?: string | null; visibility: "private" | "public"; active: boolean; created_at?: string };
export type OrderLine = { product_id: string; name: string; size: string | null; qty: number; price_dkk: number };
export type Order = { id: string; person_id: string; person_name: string; number: number; lines: OrderLine[]; total_dkk: number; status: "awaiting_payment" | "paid" | "delivered" | "cancelled"; claimed_paid_at: string | null; created_at: string };

export type PunchCardType = { id: string; name: string; punches: number; valid_days: number; price_dkk: number; active: boolean };
export type PunchCard = { id: string; type_id: string; type_name: string; person_id: string; person_name: string; punches_total: number; punches_left: number; used: number; expires_on: string; status: "awaiting_payment" | "active" | "expired"; claimed_paid_at: string | null; price_dkk: number; created_at: string };

export type Milestone = { id: string; person_id: string; person_name: string; title: string; reached_on: string | null; team_id: string | null; team_name: string | null; given_by_name: string | null; created_at: string };
export type Notification = { id: string; person_id: string; kind: string; title: string; body: string | null; ref: Record<string, string>; read_at: string | null; created_at: string };

export interface Api {
  /* events */
  listEvents(includePast?: boolean): Promise<Event[]>;
  saveEvent(input: EventInput, id?: string): Promise<void>;
  deleteEvent(id: string): Promise<void>;
  listSignups(eventId: string): Promise<EventSignup[]>;
  signUp_(eventId: string, personId: string, on: boolean): Promise<void>;
  setSignupPaid(eventId: string, personId: string, paid: boolean): Promise<void>;
  listEventGuests(eventId: string): Promise<EventGuest[]>;
  setGuestPaid(id: string, paid: boolean): Promise<void>;
  removeEventGuest(id: string): Promise<void>;
  claimSignupPaid(eventId: string, personId: string): Promise<void>;   // "I have paid" – Line confirms
  /* shop */
  listProducts(all?: boolean): Promise<Product[]>;
  saveProduct(input: Omit<Product, "id" | "image_url"> & { image?: File | null }, id?: string): Promise<void>;
  listOrders(all?: boolean): Promise<Order[]>;
  createOrder(personId: string, lines: OrderLine[]): Promise<Order>;
  claimPaid(orderId: string): Promise<void>;
  setOrderStatus(orderId: string, status: Order["status"]): Promise<void>;
  /* punch cards */
  listPunchCardTypes(): Promise<PunchCardType[]>;
  savePunchCardType(input: Omit<PunchCardType, "id">, id?: string): Promise<void>;
  listPunchCards(all?: boolean): Promise<PunchCard[]>;
  buyPunchCard(typeId: string, personId: string): Promise<PunchCard>;
  claimPunchCardPaid(cardId: string): Promise<void>;
  activatePunchCard(cardId: string): Promise<void>;
  /* milestones */
  listMilestones(personId?: string): Promise<Milestone[]>;
  giveMilestone(personId: string, title: string, teamId: string | null): Promise<void>;
  deleteMilestone(id: string): Promise<void>;
  /* notifications */
  /** my notifications; `forPeople` narrows to these person ids (used by "Vis appen som" so a persona only sees its own) */
  listNotifications(forPeople?: string[]): Promise<Notification[]>;
  markNotificationsRead(ids?: string[]): Promise<void>;
  savePushToken(token: string, platform: "ios" | "android" | "web"): Promise<void>;
}

/* ---------------- visual pass: combined feed, results, team covers ---------------- */
export type Result = { id: string; team_id: string | null; team_name: string | null; event_title: string; placed: string; held_on: string; visibility: "private" | "public" };
export interface Api {
  listFeed(): Promise<Post[]>;                       // my teams' rooms + the school channel, newest first
  listResults(teamId?: string): Promise<Result[]>;
  addResult(input: Omit<Result, "id" | "team_name">): Promise<void>;
  deleteResult(id: string): Promise<void>;
  /** counts for the team tiles */
  teamStats(teamId: string): Promise<{ videos: number; media: number; formations: number; dancers: number; folders?: number }>;
  /* formation tool */
  listFormationSets(teamId: string): Promise<FormationSet[]>;
  createFormationSet(teamId: string, title: string): Promise<FormationSet>;
  saveFormationSet(id: string, patch: { title?: string; frames?: Frame[]; markers?: Marker[] }): Promise<void>;
  deleteFormationSet(id: string): Promise<void>;
  teamDancers(teamId: string): Promise<TeamDancer[]>;
}

/* ---------------- admin: bulk photo import ---------------- */
export interface Api {
  /** Upload one image into a team folder (creates the folder by name if missing); optionally set it as the team cover. */
  importTeamImage(teamId: string, folderName: string, file: Blob, fileName: string, asCover: boolean): Promise<void>;
}

/* ---------------- emblems (badges) ---------------- */
export type Badge = { id: string; key: string; name: string; emoji: string; description: string | null; kind: "auto" | "manual"; monthly: boolean; sort: number };
export type PersonBadge = { id: string; person_id: string; person_name: string; key: string; name: string; emoji: string; description: string | null; kind: "auto" | "manual"; team_id: string | null; team_name: string | null; period: string | null; note: string | null; given_by_name: string | null; created_at: string };
export interface Api {
  listBadges(): Promise<Badge[]>;
  /** awards: for one person, or for a whole team (latest first); no args = my people */
  listPersonBadges(filter?: { personId?: string; teamId?: string }): Promise<PersonBadge[]>;
  giveBadge(personId: string, badgeId: string, teamId: string | null, note?: string): Promise<void>;
  removeBadge(id: string): Promise<void>;
}

/* ---------------- image catalogue (admin uploads, in folders) ---------------- */
export type CatalogEntry = { id: string; folder: string; title: string | null; url: string; created_at: string };
export interface Api {
  listCatalog(): Promise<CatalogEntry[]>;
  uploadCatalog(files: File[], folder: string): Promise<CatalogEntry[]>;
  renameCatalogFolder(from: string, to: string): Promise<void>;
  deleteCatalog(id: string): Promise<void>;

  // sign-up window (0055)
  signupsOpen(): Promise<boolean>;
  setSignupsOpen(open: boolean): Promise<void>;
  /* trainers on the website: who is shown, order, title, photo and text – the same people as in the app */
  listSiteTrainers(): Promise<SiteTrainer[]>;
  saveSiteTrainer(id: string, patch: { show: boolean; title: string | null; bio: string | null; photo: string | null }): Promise<void>;
  orderSiteTrainers(ids: string[]): Promise<void>;
  addSiteTrainer(first: string, last: string): Promise<string>;
  myQuote(teamId: string, plan: string): Promise<{ before: number | null; discount_pct: number; amount: number | null; installments: number; fee: number; per_rate: number | null; note: string | null }>;
  // auditions (0056)
  applyAudition(teamId: string, personId: string): Promise<void>;
  listAuditionCandidates(teamId?: string): Promise<AuditionCandidate[]>;   // staff: a team's candidates; everyone: own + children's
  auditionSetBrief(teamId: string, video: string | null, text: string | null, eventId: string | null): Promise<void>;
  /** the audition requirements (text + video) – kept outside the team row; only the team's trainers and administrators get them here */
  auditionGetBrief(teamId: string): Promise<{ video: string | null; text: string | null }>;
  auditionSendBrief(teamId: string): Promise<number>;
  auditionDecide(id: string, status: AuditionStatus | null, scores: Record<string, number> | null, note: string | null): Promise<void>;
  auditionSendResults(teamId: string): Promise<number>;
  auditionRespond(id: string, accept: boolean, plan?: string): Promise<{ ok: boolean; already?: boolean; id?: string; reference?: string; amount_dkk?: number | null; team?: string; installments?: number; per_rate_dkk?: number | null; note?: string | null }>;
  uploadAuditionVideo(teamId: string, file: File): Promise<string>;
  auditionNewRound(teamId: string): Promise<number>;
  /** admin: offer a dancer who is not picked a place on another team (null takes the offer back) */
  auditionOffer(id: string, teamId: string | null): Promise<void>;
  /** the dancer (or a parent) answers the offer: yes = on that team at once, then the payment */
  auditionOfferRespond(id: string, accept: boolean, plan?: string): Promise<{ ok: boolean; already?: boolean; id?: string; reference?: string; amount_dkk?: number | null; team?: string; installments?: number; per_rate_dkk?: number | null; note?: string | null }>;
  /** admin: the team's current dancers who were not picked in this round – they leave the team when it is published */
  auditionLeavers(teamId: string): Promise<{ person_id: string; name: string; reason: "not_selected" | "no_answer" }[]>;
  /** admin: publish a hidden team; the listed dancers (from auditionLeavers) leave it first. Returns how many left. */
  publishTeam(teamId: string, removeIds: string[], requestPay?: boolean): Promise<{ removed: number; pay_requests: number }>;
  /** am I under 18 with a parent in the app? Then the parent signs me up, answers a binding place and pays. */
  needsParent(personId: string): Promise<boolean>;
  /** a dancer under 18 asks the parents to sign up and pay for a team; returns how many parents were told (0 = already asked today) */
  askParentSignup(teamId: string, personId: string): Promise<number>;
  /** admin: cancel the round before any answer is sent – sign-ups of the round are removed, the team is visible again, nobody is told */
  auditionCancelRound(teamId: string): Promise<number>;
  /** admin: send the payment request to the accepted dancers who have not got one (publishTeam does it by default) */
  auditionRequestPayment(teamId: string): Promise<number>;
  /** the dancer (or a parent) picks a plan for an accepted place once the team is published – same answer as auditionRespond */
  auditionPay(id: string, plan?: string): Promise<{ ok: boolean; already?: boolean; id?: string; reference?: string; amount_dkk?: number | null; team?: string; installments?: number; per_rate_dkk?: number | null; note?: string | null }>;
  // insights + feedback (0054)
  touchSeen(): Promise<void>;
  appInsights(): Promise<Insights>;
  storageUsage(): Promise<StorageUsage>;
  sendFeedback(mood: Feedback["mood"], body: string, context: string): Promise<void>;
  listFeedback(): Promise<Feedback[]>;
  markFeedbackRead(id: string): Promise<void>;
  /** trainer/admin: take one dancer off one team (membership delete; admin may remove any role) */
  removeMembership(personId: string, teamId: string, role: Role): Promise<void>;
}

export type TeamInviteStatus = { team_id: string; people: number; not_invited: number; invited: number; logged_in: number; waiting: number };
export type ClientError = { id: string; created_at: string; message: string; stack: string | null; url: string | null; ua: string | null; app_version: string | null; person_id: string | null };
